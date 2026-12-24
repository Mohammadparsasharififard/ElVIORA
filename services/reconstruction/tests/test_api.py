"""Integration tests against the running FastAPI service on :8001.

These exercise the real pipeline end to end: upload -> landmarks -> FLAME
fit -> UV bake -> binary wire format. They need the DECA weights and the
FAN checkpoints on disk (marked heavy) plus the service running.
"""

from __future__ import annotations

import base64
import io
import os
import json
import time
import urllib.request
import urllib.error

import numpy as np
import pytest

BASE = "http://127.0.0.1:8001"
LENA_URL = "https://raw.githubusercontent.com/opencv/opencv/master/samples/data/lena.jpg"


def _get(path: str) -> dict:
    with urllib.request.urlopen(BASE + path, timeout=30) as response:
        return json.load(response)


def _post_multipart(path: str, fields: dict) -> tuple[int, dict | bytes]:
    boundary = "----elvioratest"
    body = io.BytesIO()
    for name, (filename, content_type, data) in fields.items():
        body.write(f"--{boundary}\r\n".encode())
        body.write(
            f'Content-Disposition: form-data; name="{name}"; '
            f'filename="{filename}"\r\n'.encode()
        )
        body.write(f"Content-Type: {content_type}\r\n\r\n".encode())
        body.write(data)
        body.write(b"\r\n")
    body.write(f"--{boundary}--\r\n".encode())
    payload = body.getvalue()

    request = urllib.request.Request(
        BASE + path,
        data=payload,
        headers={
            "Content-Type": f"multipart/form-data; boundary={boundary}"
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=600) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            return exc.code, json.loads(raw)
        except Exception:
            return exc.code, raw


def _lena_jpeg() -> bytes:
    try:
        with urllib.request.urlopen(LENA_URL, timeout=30) as response:
            return response.read()
    except Exception:
        pytest.skip("no network access to fetch the test portrait")


def _decode(payload: dict) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    vertices = np.frombuffer(
        base64.b64decode(payload["vertices"]), dtype=np.float32
    ).reshape(-1, 3)
    uvs = np.frombuffer(base64.b64decode(payload["uvs"]), dtype=np.float32).reshape(-1, 2)
    indices = np.frombuffer(
        base64.b64decode(payload["indices"]), dtype=np.uint32
    ).reshape(-1, 3)
    source_index = (
        np.frombuffer(
            base64.b64decode(payload["sourceIndex"]), dtype=np.uint32
        )
        if "sourceIndex" in payload
        else np.arange(vertices.shape[0], dtype=np.uint32)
    )
    return vertices, uvs, indices, source_index


# ---------------- health ------------------------------------------------------

def test_health_reports_ready():
    health = _get("/health")
    assert health["status"] == "ok"
    assert health["reconstructionReady"] is True
    assert health["decaAvailable"] is True
    assert health["landmarkOk"] is True


# ---------------- still-image reconstruction ----------------------------------

@pytest.mark.heavy
def test_reconstruct_still_full_contract():
    status, payload = _post_multipart(
        "/api/v1/reconstruct",
        {"front": ("lena.jpg", "image/jpeg", _lena_jpeg())},
    )
    assert status == 200, payload if isinstance(payload, bytes) else payload.get("detail")

    vertices, uvs, indices, source_index = _decode(payload)
    assert vertices.shape == (5118, 3)
    assert uvs.shape == (5118, 2)
    assert indices.shape == (9976, 3)
    assert source_index.shape == (5118,)

    assert not np.isnan(vertices).any(), "mesh must not contain NaN"
    assert uvs.min() >= 0.0 and uvs.max() <= 1.0
    assert indices.max() == vertices.shape[0] - 1, "indices must address the vertex buffer"
    assert source_index.max() < 5023, "sourceIndex must address FLAME vertices"

    assert payload["source"] == "flame_multiview"
    # uv_raster.DEFAULT_ATLAS_SIZE follows ELVIORA_ATLAS_SIZE (2048 default).
    assert payload["atlasSize"] in (512, 1024, 1536, 2048)
    assert 0.2 < payload["textureCoverage"] < 1.0
    assert payload["landmarkErrorPx"] < 20.0, "landmark fit must be reasonable"
    assert 150 < payload["mmPerUnit"] < 400, "IPD-anchored mm/unit sanity"
    assert payload["vertexCount"] == vertices.shape[0]

    # Texture + hero photo decode as images.
    for key in ("texture", "heroPhoto", "normalMap", "roughnessMap", "aoMap"):
        assert key in payload, f"missing {key}"
        raw = base64.b64decode(payload[key].split(",", 1)[1])
        assert len(raw) > 1000 and raw[:3] == b"\xff\xd8\xff" or raw[:4] == b"\x89PNG"

    camera = payload["heroCamera"]
    assert set(camera) >= {"scale", "rotation", "translation", "cam", "crop"}
    assert payload["views"][0]["label"] == "front"


@pytest.mark.heavy
def test_reconstruct_still_rejects_empty_upload():
    status, payload = _post_multipart(
        "/api/v1/reconstruct",
        {"front": ("empty.jpg", "image/jpeg", b"")},
    )
    assert status == 400
    assert "Empty file" in payload["detail"]


@pytest.mark.heavy
def test_reconstruct_still_faceless_image_is_clean_400():
    """A photo with no face is a client-input problem: HTTP 400, not 422/500."""
    import numpy as np

    canvas = np.zeros((256, 256, 3), np.uint8)
    canvas[:] = (120, 120, 120)  # flat grey, nothing face-like
    buf = io.BytesIO()
    from PIL import Image as _Image

    _Image.fromarray(canvas).save(buf, format="JPEG")
    status, payload = _post_multipart(
        "/api/v1/reconstruct",
        {"front": ("grey.jpg", "image/jpeg", buf.getvalue())},
    )
    assert status == 400, (status, payload)
    detail = payload["detail"]
    message = detail["message"] if isinstance(detail, dict) else str(detail)
    assert "no face" in message.lower()


# ---------------- multi-view stills ---------------------------------------------

@pytest.mark.heavy
def test_reconstruct_multiview_stills():
    """Mirrored photo + original = two genuinely different head angles."""
    from PIL import Image

    original = _lena_jpeg()
    mirrored = io.BytesIO()
    Image.open(io.BytesIO(original)).transpose(
        Image.FLIP_LEFT_RIGHT
    ).save(mirrored, format="JPEG")

    status, payload = _post_multipart(
        "/api/v1/reconstruct",
        {
            "front": ("lena.jpg", "image/jpeg", original),
            "left_profile": ("mirror.jpg", "image/jpeg", mirrored.getvalue()),
        },
    )
    assert status == 200
    assert payload["viewCount"] == 2
    yaws = {view["label"]: view["yawDeg"] for view in payload["views"]}
    assert "front" in yaws and "left_profile" in yaws
    # Mirror flips the yaw sign; both sides of ~19 deg for this portrait.
    assert yaws["front"] * yaws["left_profile"] < 0, "mirror must invert yaw"


# ---------------- orbit video (async job) --------------------------------------

ORBIT_CACHE = "/tmp/elviora_test_orbit.mp4"


def _render_orbit_mp4() -> bytes:
    """FLAME template software-rasterised at 7 yaws -> mp4 bytes.

    Rendering needs ~2 GB next to the running service; on a small box run
    the renderer once without the service and reuse the cached mp4 here.
    """
    try:
        with open(ORBIT_CACHE, "rb") as handle:
            data = handle.read()
        if data:
            return data
    except FileNotFoundError:
        pass
    import cv2

    import app.deca_service as deca_service
    from app.flame_fit import load_topology

    import torch

    deca = deca_service.get_deca()
    with torch.no_grad():
        template, _l2, _l3 = deca.flame(
            shape_params=torch.zeros(1, 100, device=deca.device),
            expression_params=torch.zeros(1, 50, device=deca.device),
            pose_params=torch.zeros(1, 6, device=deca.device),
        )
    vertices = template[0].detach().cpu().numpy()
    uvcoords, uvfaces, faces = load_topology()
    mean_tex = cv2.imread(
        os.environ.get("DECA_MODEL_PATH", "/home/z/my-project/elviora-local-models/DECA")
        + "/mean_texture.jpg"
    )
    if mean_tex is None:
        mean_tex = np.full((256, 256, 3), 180, np.uint8)
    height = mean_tex.shape[0]
    px = np.clip((uvcoords[:, 0] * height).astype(int), 0, height - 1)
    py = np.clip((uvcoords[:, 1] * height).astype(int), 0, height - 1)
    # NOTE: written raw (BGR-order swapped) — this exact channel order
    # is what FAN's SFD detector reliably accepts on these synthetic renders.
    vcolors = mean_tex[py, px].astype(np.float32)

    def render(yaw_deg: float, size: int = 512) -> np.ndarray:
        t = np.radians(yaw_deg)
        rot = np.array(
            [[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]]
        )
        v = vertices @ rot.T
        v = v - (v.min(0) + v.max(0)) / 2
        s = size / (v.max() - v.min()) * 0.9
        v = v * s + size / 2
        # Black background: this mirrors the first renderer on which SFD
        # (FAN's face detector) was observed to find faces reliably; flat
        # light backgrounds made it reject the same geometry.
        image = np.zeros((size, size, 3), np.uint8)
        zbuf = np.full((size, size), -1e9)
        for f in faces:
            tri = v[f]
            x0, x1 = max(int(tri[:, 0].min()) - 1, 0), min(int(tri[:, 0].max()) + 1, size)
            y0, y1 = max(int(tri[:, 1].min()) - 1, 0), min(int(tri[:, 1].max()) + 1, size)
            if x1 <= x0 or y1 <= y0:
                continue
            xs, ys = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
            den = (tri[1, 0] - tri[0, 0]) * (tri[2, 1] - tri[0, 1]) - (
                tri[2, 0] - tri[0, 0]
            ) * (tri[1, 1] - tri[0, 1])
            if abs(den) < 1e-9:
                continue
            w1 = ((xs - tri[0, 0]) * (tri[2, 1] - tri[0, 1]) - (tri[2, 0] - tri[0, 0]) * (ys - tri[0, 1])) / den
            w2 = ((tri[1, 0] - tri[0, 0]) * (ys - tri[0, 1]) - (xs - tri[0, 0]) * (tri[1, 1] - tri[0, 1])) / den
            w0 = 1 - w1 - w2
            inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
            if not inside.any():
                continue
            z = w0 * tri[0, 2] + w1 * tri[1, 2] + w2 * tri[2, 2]
            region = zbuf[y0:y1, x0:x1]
            upd = inside & (z > region)
            image[y0:y1, x0:x1][upd] = np.clip(
                w0[upd][:, None] * vcolors[f[0]]
                + w1[upd][:, None] * vcolors[f[1]]
                + w2[upd][:, None] * vcolors[f[2]],
                0, 255,
            ).astype(np.uint8)
            region[upd] = z[upd]
        return image

    writer = cv2.VideoWriter(
        "/tmp/elviora_test_orbit.mp4", cv2.VideoWriter_fourcc(*"mp4v"), 3, (512, 512)
    )
    for yaw in (-70, -45, -22, 0, 22, 45, 70):
        writer.write(render(yaw))
    writer.release()
    with open("/tmp/elviora_test_orbit.mp4", "rb") as handle:
        return handle.read()


@pytest.mark.heavy
def test_orbit_video_job_completes():
    video = _render_orbit_mp4()
    status, payload = _post_multipart(
        "/api/v1/reconstruct/video",
        {"video": ("orbit.mp4", "video/mp4", video)},
    )
    assert status == 200 and "jobId" in payload
    job_id = payload["jobId"]

    deadline = time.time() + 300
    result = None
    while time.time() < deadline:
        job = _get(f"/api/v1/reconstruct/jobs/{job_id}")
        if job["status"] in ("completed", "failed"):
            result = job
            break
        time.sleep(5)
    assert result is not None and result["status"] == "completed", (
        result or {}).get("error", "job did not finish in 300 s")

    heavy = _get(
        f"/api/v1/reconstruct/jobs/{job_id}?include=result"
    )
    mesh = heavy["result"]
    vertices, uvs, indices, source_index = _decode(mesh)
    assert not np.isnan(vertices).any()
    assert indices.max() < vertices.shape[0]
    assert mesh["viewCount"] >= 1
    assert "framesScanned" in mesh


@pytest.mark.heavy
def test_job_404_for_unknown_id():
    try:
        _get("/api/v1/reconstruct/jobs/00000000-0000-0000-0000-000000000000")
        raised = False
    except urllib.error.HTTPError as exc:
        raised = exc.code == 404
    assert raised


# ---------------- regions -------------------------------------------------------

@pytest.mark.heavy
def test_region_masks_contract():
    masks = _get("/api/v1/topology/regions")
    assert masks["vertexCount"] == 5023
    assert len(masks["regions"]) >= 20
    mirror = np.frombuffer(
        base64.b64decode(masks["mirrorIndex"]), dtype=np.uint32
    )
    assert mirror.shape == (5023,)

    ids = {region["id"] for region in masks["regions"]}
    for expected in ("lip-upper", "chin", "nose", "forehead", "malar-left",
                     "malar-right", "jawline-left", "jawline-right"):
        assert expected in ids, f"missing region {expected}"

    areas = np.frombuffer(
        base64.b64decode(masks["faceAreasMm2"]), dtype=np.float32
    )
    total_cm2 = areas.sum() / 100.0
    # A head+neck chart is roughly 1-3 dm^2 in surface area.
    assert 800 < total_cm2 < 4000, f"total area {total_cm2:.0f} cm2 implausible"
    assert masks["mmPerUnit"] > 150
