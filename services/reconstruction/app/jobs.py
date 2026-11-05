"""
Async job store for reconstruction.

Jobs are mirrored to disk. They used to be memory-only, which meant every API
restart turned in-flight jobs into a client polling loop against 404s, and a
completed model was lost if the process died before the browser collected it.

Workers are serialized (depth 1) so concurrent orbit uploads do not 4-way
contend for the same GPU.
"""

from __future__ import annotations

import json
import os
import threading
import time
import uuid
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Callable

JOB_DIR = Path(
    os.environ.get("ELVIORA_JOB_DIR")
    or (Path(__file__).resolve().parents[1] / "var" / "jobs")
)
JOB_RETENTION_SECONDS = float(os.environ.get("ELVIORA_JOB_RETENTION", 6 * 3600))


@dataclass
class ReconstructJob:
    id: str
    status: str = "queued"  # queued | running | completed | failed
    progress: float = 0.0
    stage: str = "queued"
    message: str = ""
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    result: dict[str, Any] | None = None
    preview: dict[str, Any] | None = None
    error: str | None = None


_lock = threading.Lock()
_jobs: dict[str, ReconstructJob] = {}
_worker_gate = threading.Semaphore(1)


def _job_path(job_id: str) -> Path:
    return JOB_DIR / f"{job_id}.json"


def _persist(job: ReconstructJob) -> None:
    try:
        JOB_DIR.mkdir(parents=True, exist_ok=True)
        path = _job_path(job.id)
        temporary = path.with_suffix(".json.tmp")
        temporary.write_text(json.dumps(asdict(job)), encoding="utf-8")
        temporary.replace(path)
    except Exception:
        pass


def _load(job_id: str) -> ReconstructJob | None:
    path = _job_path(job_id)
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return ReconstructJob(**data)
    except Exception:
        return None


def prune_old_jobs() -> None:
    """Drop finished jobs past the retention window."""
    cutoff = time.time() - JOB_RETENTION_SECONDS
    with _lock:
        stale = [
            job_id
            for job_id, job in _jobs.items()
            if job.updated_at < cutoff and job.status in ("completed", "failed")
        ]
        for job_id in stale:
            _jobs.pop(job_id, None)

    if not JOB_DIR.is_dir():
        return
    for path in JOB_DIR.glob("*.json"):
        try:
            if path.stat().st_mtime < cutoff:
                path.unlink(missing_ok=True)
        except OSError:
            continue


def create_job() -> ReconstructJob:
    job = ReconstructJob(id=str(uuid.uuid4()))
    with _lock:
        _jobs[job.id] = job
    _persist(job)
    return job


def get_job(job_id: str) -> ReconstructJob | None:
    with _lock:
        job = _jobs.get(job_id)
    if job is not None:
        return job

    restored = _load(job_id)
    if restored is None:
        return None
    if restored.status in ("queued", "running"):
        restored.status = "failed"
        restored.stage = "failed"
        restored.error = (
            "The reconstruction service restarted while this job was running."
        )
        restored.message = restored.error
    with _lock:
        _jobs[job_id] = restored
    return restored


def update_job(job_id: str, **kwargs: Any) -> ReconstructJob | None:
    with _lock:
        job = _jobs.get(job_id)
        if not job:
            return None
        for key, value in kwargs.items():
            setattr(job, key, value)
        job.updated_at = time.time()
        snapshot = job

    if snapshot.status in ("completed", "failed") or "preview" in kwargs:
        _persist(snapshot)
    return snapshot


def job_to_dict(
    job: ReconstructJob,
    *,
    include_result: bool = False,
    include_preview: bool = False,
) -> dict[str, Any]:
    """
    Light by default: status/progress only.

    Mesh payloads are multi-megabyte; embedding them on every 2s poll is what
    made the UI feel frozen while a job was still healthy.
    """
    payload: dict[str, Any] = {
        "jobId": job.id,
        "status": job.status,
        "progress": job.progress,
        "stage": job.stage,
        "message": job.message,
        "createdAt": job.created_at,
        "updatedAt": job.updated_at,
        "error": job.error,
        "hasPreview": job.preview is not None,
        "hasResult": job.result is not None,
    }
    if include_preview and job.preview is not None:
        payload["preview"] = job.preview
    if include_result and job.result is not None:
        payload["result"] = job.result
    # When the client asks for the mesh once, also send preview if that is all
    # we have (preview_fallback completions).
    if include_result and job.result is None and job.preview is not None:
        payload["preview"] = job.preview
    return payload


def run_in_background(fn: Callable[[], None]) -> None:
    """Run fn on a daemon thread, serialized behind the GPU worker gate."""

    def gated() -> None:
        with _worker_gate:
            fn()

    thread = threading.Thread(target=gated, daemon=True)
    thread.start()
