"""Smoke: still reconstruct + light job poll + one-scan orbit if a video exists."""
from __future__ import annotations

import base64
import json
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JOB_DIR = ROOT / "var" / "jobs"
SMOKE = ROOT / "var" / "smoke"
API = "http://127.0.0.1:8001"


def _multipart(field: str, filename: str, data: bytes, content_type: str) -> tuple[bytes, str]:
    boundary = "----elviora-smoke"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n"
    ).encode() + data + f"\r\n--{boundary}--\r\n".encode()
    return body, f"multipart/form-data; boundary={boundary}"


def find_face_image() -> Path:
    SMOKE.mkdir(parents=True, exist_ok=True)
    face = SMOKE / "face.jpg"
    for path in sorted(JOB_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        data = json.loads(path.read_text(encoding="utf-8"))
        result = data.get("result") or data.get("preview") or {}
        hero = result.get("heroPhoto") or result.get("texture")
        if not hero:
            continue
        if isinstance(hero, str) and hero.startswith("data:"):
            hero = hero.split(",", 1)[1]
        raw = base64.b64decode(hero)
        # heroPhoto may be PNG; curl/API accepts either
        out = SMOKE / ("face.png" if raw[:8] == b"\x89PNG\r\n\x1a\n" else "face.jpg")
        out.write_bytes(raw)
        print(f"face_from_job={path.name} bytes={len(raw)} path={out}")
        return out

    url = (
        "https://upload.wikimedia.org/wikipedia/commons/thumb/"
        "1/1f/Woman_1.jpg/440px-Woman_1.jpg"
    )
    urllib.request.urlretrieve(url, face)
    print(f"face_downloaded bytes={face.stat().st_size}")
    return face


def find_orbit_video() -> Path | None:
    temp = Path(os.environ.get("TEMP", r"C:\Users\MH.SharifiFard\AppData\Local\Temp"))
    for folder in temp.glob("elviora-job-*"):
        for video in folder.rglob("*"):
            if video.suffix.lower() in {".webm", ".mp4", ".mov"} and video.stat().st_size > 50_000:
                print(f"orbit_video={video} bytes={video.stat().st_size}")
                return video
    return None


def post_still(face: Path) -> None:
    ctype = "image/png" if face.suffix.lower() == ".png" else "image/jpeg"
    body, header = _multipart("front", face.name, face.read_bytes(), ctype)
    req = urllib.request.Request(
        f"{API}/api/v1/reconstruct",
        data=body,
        headers={"Content-Type": header},
        method="POST",
    )
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=180) as resp:
        payload = json.loads(resp.read().decode())
    dt = time.time() - t0
    print(
        "still_ok",
        f"sec={dt:.1f}",
        f"source={payload.get('source')}",
        f"verts={payload.get('vertexCount')}",
        f"quality={payload.get('quality')}",
        f"atlas={payload.get('atlasSize')}",
        f"err={payload.get('landmarkErrorPx')}",
    )


def check_light_poll() -> None:
    jobs = sorted(JOB_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not jobs:
        print("light_skip no jobs")
        return
    job_id = json.loads(jobs[0].read_text(encoding="utf-8"))["id"]
    with urllib.request.urlopen(f"{API}/api/v1/reconstruct/jobs/{job_id}") as resp:
        light = resp.read()
    with urllib.request.urlopen(
        f"{API}/api/v1/reconstruct/jobs/{job_id}?include=result"
    ) as resp:
        heavy = resp.read()
    light_json = json.loads(light)
    assert "result" not in light_json, light_json.keys()
    assert light_json.get("hasResult") is True or light_json.get("hasPreview") is True
    print(f"light_ok bytes={len(light)} heavy_bytes={len(heavy)} ratio={len(heavy)/max(1,len(light)):.0f}x")


def post_orbit(video: Path) -> None:
    body, header = _multipart("video", video.name, video.read_bytes(), "video/webm")
    req = urllib.request.Request(
        f"{API}/api/v1/reconstruct/video",
        data=body,
        headers={"Content-Type": header},
        method="POST",
    )
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=60) as resp:
        started = json.loads(resp.read().decode())
    job_id = started["jobId"]
    print(f"orbit_job={job_id}")

    # Ensure a second POST would queue behind depth-1 (we just check single job progress)
    last_stage = None
    frames_seen = False
    while True:
        with urllib.request.urlopen(f"{API}/api/v1/reconstruct/jobs/{job_id}") as resp:
            status = json.loads(resp.read().decode())
        if status.get("stage") != last_stage:
            print(
                f"  stage={status.get('stage')} progress={status.get('progress')} "
                f"msg={status.get('message')}"
            )
            last_stage = status.get("stage")
        if status.get("stage") == "frames" or "sharpest" in (status.get("message") or "").lower():
            frames_seen = True
        if status["status"] in ("completed", "failed"):
            break
        if time.time() - t0 > 240:
            raise TimeoutError("orbit job timed out")
        time.sleep(2)

    dt = time.time() - t0
    with urllib.request.urlopen(
        f"{API}/api/v1/reconstruct/jobs/{job_id}?include=result"
    ) as resp:
        final = json.loads(resp.read().decode())
    result = final.get("result") or {}
    print(
        "orbit_done",
        f"sec={dt:.1f}",
        f"status={final.get('status')}",
        f"source={result.get('source')}",
        f"quality={result.get('quality')}",
        f"atlas={result.get('atlasSize')}",
        f"views={result.get('viewCount')}",
        f"framesScanned={result.get('framesScanned')}",
        f"err={result.get('landmarkErrorPx')}",
        f"frames_stage={frames_seen}",
    )


import os

def main() -> None:
    check_light_poll()
    face = find_face_image()
    try:
        post_still(face)
    except urllib.error.HTTPError as exc:
        print("still_fail", exc.read().decode()[:500])
        raise

    video = find_orbit_video()
    if video is None:
        print("orbit_skip no leftover video found")
        return
    post_orbit(video)


if __name__ == "__main__":
    main()
