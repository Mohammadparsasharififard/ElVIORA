from __future__ import annotations

import base64
import io
import os
import shutil
import tempfile
from contextlib import asynccontextmanager
from pathlib import Path

# Disable torch.compile / inductor before any torch-using import. Triton is not
# available on Windows; without this, face_alignment's default compile=True path
# raises RuntimeError and the still-image reconstruct endpoint returns 422.
os.environ.setdefault("TORCHDYNAMO_DISABLE", "1")
os.environ.setdefault("TORCH_COMPILE_DISABLE", "1")

try:
    import multiprocessing as _mp
    import sys as _sys

    # Windows venv: keep worker children on the same interpreter.
    if hasattr(_mp, "set_executable"):
        _mp.set_executable(_sys.executable)
except Exception:
    pass

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

from app.deca_service import get_deca, get_deca_status, is_deca_available
from app.face_crop import crop_face_square
from app.face_pipeline import (
    FAST_ATLAS_SIZE,
    QUALITY_ATLAS_SIZE,
    reconstruct_orbit_video,
    reconstruct_preview,
)
from app.flame_regions import region_masks_response
from app.hq_status import get_hq_status
from app.jobs import (
    create_job,
    get_job,
    job_to_dict,
    prune_old_jobs,
    run_in_background,
    update_job,
)
from app.landmarks_mv import get_landmark_status
from app.reconstruct import ReconstructionUnavailable, reconstruct_from_images


class NoFaceDetected(ValueError):
    """No face was detectable in the uploads — a client-input problem.

    The pipeline signals this with plain RuntimeError messages ("No face was
    found…", "No usable views…"), so the exception type alone cannot carry it;
    the endpoints below match on the message and re-raise as this type to map
    it onto a clean HTTP 400 instead of a server-fault 422/500.
    """


_NO_FACE_MARKERS = (
    "no face was found",
    "no face detected",
    "no usable views",
    "no frames with a detectable face",
)


def _warmup_models() -> None:
    """Load DECA, landmarks, and UV raster caches so the first request is warm."""
    print("[warmup] Loading DECA…", flush=True)
    try:
        get_deca()
        print("[warmup] DECA ready", flush=True)
    except Exception as exc:  # noqa: BLE001
        print(f"[warmup] DECA failed: {exc}", flush=True)

    status = get_landmark_status()
    if status.get("landmarkOk"):
        print(f"[warmup] landmarks ({status.get('landmarkBackend')})", flush=True)
    else:
        print(f"[warmup] landmarks failed: {status.get('landmarkError')}", flush=True)

    try:
        from app.uv_raster import build_cache_for_topology

        for size in (FAST_ATLAS_SIZE, QUALITY_ATLAS_SIZE):
            info = build_cache_for_topology(size)
            print(
                f"[warmup] UV raster {size} (coverage={info.get('coverage', 0.0):.3f})",
                flush=True,
            )
    except Exception as exc:  # noqa: BLE001
        print(f"[warmup] UV raster cache failed: {exc}", flush=True)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _warmup_models()
    yield


app = FastAPI(
    title="ElVIORA Reconstruction Service",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def _read_image(upload: UploadFile) -> Image.Image:
    data = await upload.read()
    if not data:
        raise HTTPException(status_code=400, detail=f"Empty file: {upload.filename}")
    try:
        return Image.open(io.BytesIO(data))
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail=f"Invalid image: {upload.filename}"
        ) from exc


@app.get("/health")
async def health():
    deca = get_deca_status()
    hq = get_hq_status()
    landmarks = get_landmark_status()
    return {
        "status": "ok",
        "reconstructionReady": bool(deca["decaAvailable"] and landmarks["landmarkOk"]),
        **deca,
        **landmarks,
        **hq,
    }


@app.post("/api/v1/reconstruct")
async def reconstruct(
    front: UploadFile = File(...),
    left_profile: UploadFile | None = File(None),
    right_profile: UploadFile | None = File(None),
):
    front_image = await _read_image(front)
    left_image = await _read_image(left_profile) if left_profile else None
    right_image = await _read_image(right_profile) if right_profile else None

    if front_image.width < 64 or front_image.height < 64:
        raise HTTPException(
            status_code=400,
            detail="Front image is too small. Use a clear face photo (min 64px).",
        )

    try:
        result = reconstruct_from_images(front_image, left_image, right_image)
    except ReconstructionUnavailable as exc:
        raise HTTPException(
            status_code=503,
            detail={"message": str(exc), "reasons": exc.reasons},
        ) from exc
    except RuntimeError as exc:
        if any(marker in str(exc).lower() for marker in _NO_FACE_MARKERS):
            raise HTTPException(
                status_code=400,
                detail={
                    "message": str(exc),
                    "hint": "Upload a clear, well-lit portrait with the face fully visible.",
                },
            ) from exc
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    result["decaAvailable"] = is_deca_available()
    return result


@app.post("/api/v1/reconstruct/debug")
async def reconstruct_debug(front: UploadFile = File(...)):
    front_image = await _read_image(front)
    cropped, meta = crop_face_square(front_image)
    buffer = io.BytesIO()
    cropped.save(buffer, format="PNG")
    crop_b64 = base64.b64encode(buffer.getvalue()).decode("ascii")
    return {
        "health": {**get_deca_status(), **get_landmark_status(), **get_hq_status()},
        "cropMeta": meta,
        "cropPreviewPngBase64": crop_b64,
    }


@app.post("/api/v1/reconstruct/video")
async def reconstruct_video(
    video: UploadFile = File(...),
    mode: str = Form("facial"),
):
    """Start an async multi-view reconstruction from an orbit video.

    ``mode=facial`` — face→ears→neck coverage (default FLAME multi-view).
    ``mode=full360`` — slower full orbit; uses HQ photogrammetry when CUDA/COLMAP
    /OpenMVS are available, otherwise a wider FLAME bucket set (still not a
    photographic complete cranium).
    """
    data = await video.read()
    if not data or len(data) < 1000:
        raise HTTPException(status_code=400, detail="Video file is empty or too small.")

    capture_mode = (mode or "facial").strip().lower()
    if capture_mode not in ("facial", "full360"):
        capture_mode = "facial"

    if not is_deca_available():
        status = get_deca_status()
        raise HTTPException(
            status_code=503,
            detail={
                "message": "Reconstruction model unavailable.",
                "reasons": status["reasons"],
            },
        )

    prune_old_jobs()

    job = create_job()
    suffix = Path(video.filename or "orbit.webm").suffix or ".webm"
    work_dir = Path(tempfile.mkdtemp(prefix=f"elviora-job-{job.id}-"))
    video_path = work_dir / f"input{suffix}"
    video_path.write_bytes(data)

    update_job(
        job.id,
        status="queued",
        stage="queued",
        message="Queued for reconstruction",
        progress=0.0,
    )

    def worker() -> None:
        try:
            from app.face_pipeline import (
                FULL_HEAD_MAX_CANDIDATES,
                FULL_HEAD_YAW_BUCKETS,
                INTERACTIVE_MAX_CANDIDATES,
                INTERACTIVE_YAW_BUCKETS,
            )
            from app.frame_extract import select_orbit_views
            from app.hq_status import get_hq_status

            update_job(
                job.id,
                status="running",
                stage="frames",
                message="Finding the sharpest frame at each head angle",
                progress=0.02,
            )

            hq_status = get_hq_status()
            use_hq = capture_mode == "full360" and bool(
                hq_status.get("hqPipelineAvailable")
            )

            if use_hq:
                from app.hq_pipeline import reconstruct_video_hq

                def on_hq_progress(fraction: float, stage: str, message: str) -> None:
                    scaled = 0.05 + max(0.0, min(1.0, fraction)) * 0.95
                    update_job(
                        job.id,
                        status="running",
                        progress=scaled,
                        stage=stage,
                        message=message,
                    )

                update_job(
                    job.id,
                    stage="hq",
                    message="Full-head HQ photogrammetry (complete cranium when coverage allows)",
                    progress=0.05,
                )
                result = reconstruct_video_hq(
                    video_path,
                    progress=on_hq_progress,
                    work_root=work_dir / "hq",
                )
                update_job(
                    job.id,
                    status="completed",
                    progress=1.0,
                    stage="done",
                    message="HQ full-head reconstruction complete",
                    result=result,
                )
                return

            yaw_buckets = (
                FULL_HEAD_YAW_BUCKETS
                if capture_mode == "full360"
                else INTERACTIVE_YAW_BUCKETS
            )
            max_candidates = (
                FULL_HEAD_MAX_CANDIDATES
                if capture_mode == "full360"
                else INTERACTIVE_MAX_CANDIDATES
            )

            # One FAN scan for both preview and the full fit — the old path
            # scanned once for a frontal preview and again for the orbit.
            selection = select_orbit_views(
                video_path,
                work_dir / "views",
                buckets=yaw_buckets,
                max_candidates=max_candidates,
            )

            try:
                update_job(
                    job.id,
                    stage="preview",
                    message="Building a quick preview",
                    progress=0.05,
                )
                preview = reconstruct_preview(
                    Image.open(selection.hero.path).convert("RGB")
                )
                update_job(job.id, preview=preview)
            except Exception as preview_exc:  # noqa: BLE001
                update_job(job.id, message=f"Preview skipped: {preview_exc}")

            def on_progress(fraction: float, stage: str, message: str) -> None:
                # Keep room after the shared scan / preview (0–0.08).
                scaled = 0.08 + max(0.0, min(1.0, fraction)) * 0.92
                update_job(
                    job.id,
                    status="running",
                    progress=scaled,
                    stage=stage,
                    message=message,
                )

            result = reconstruct_orbit_video(
                video_path,
                work_dir / "recon",
                progress=on_progress,
                quality="quality",
                selection=selection,
                yaw_buckets=yaw_buckets,
                max_candidates=max_candidates,
            )
            if capture_mode == "full360":
                warnings = list(result.get("captureWarnings") or [])
                warnings.append(
                    "Full facial head with wider orbit — not a photographic complete "
                    "cranium. Enable CUDA + HQ photogrammetry for true rear coverage."
                )
                result["captureWarnings"] = warnings
            update_job(
                job.id,
                status="completed",
                progress=1.0,
                stage="done",
                message="Reconstruction complete",
                result=result,
            )
        except Exception as exc:  # noqa: BLE001
            job_state = get_job(job.id)
            if job_state and job_state.preview:
                update_job(
                    job.id,
                    status="completed",
                    progress=1.0,
                    stage="preview_fallback",
                    message=f"Full reconstruction failed — showing the preview. {exc}",
                    result={**job_state.preview, "fitError": str(exc)},
                    error=str(exc),
                )
            else:
                update_job(
                    job.id,
                    status="failed",
                    stage="failed",
                    message=str(exc),
                    error=str(exc),
                    progress=0.95,
                )
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)

    run_in_background(worker)
    return {"jobId": job.id}


@app.get("/api/v1/topology/regions")
async def topology_regions():
    """
    Anatomical region masks for the FLAME topology.

    Static for a given topology, so the client fetches this once and caches it
    rather than having it repeated inside every mesh payload.
    """
    if not is_deca_available():
        raise HTTPException(
            status_code=503,
            detail={
                "message": "Reconstruction model unavailable.",
                "reasons": get_deca_status()["reasons"],
            },
        )
    try:
        return region_masks_response()
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/v1/reconstruct/jobs/{job_id}")
async def reconstruct_job_status(
    job_id: str,
    include: str | None = Query(
        default=None,
        description="Comma-separated: preview, result. Status-only when omitted.",
    ),
):
    job = get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    parts = {part.strip().lower() for part in (include or "").split(",") if part.strip()}
    return job_to_dict(
        job,
        include_preview="preview" in parts,
        include_result="result" in parts,
    )
