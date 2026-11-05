"""
Frame selection from an orbit video.

Selection is driven by head pose rather than sharpness alone: we keep the
sharpest frame in each of a set of yaw buckets, so the fitter always gets
angular coverage instead of a pile of frames that happen to be crisp but all
show the same view.

``extract_keyframes`` / ``pick_frontal_frame`` remain for the legacy
photogrammetry path.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

from app.landmarks_mv import FaceLandmarks, detect_landmarks, face_sharpness

DEFAULT_YAW_BUCKETS: tuple[float, ...] = (
    -70.0,
    -45.0,
    -22.0,
    0.0,
    22.0,
    45.0,
    70.0,
)
BUCKET_TOLERANCE_DEG = 12.0
MIN_USEFUL_COVERAGE_DEG = 70.0
FRONTAL_TOLERANCE_DEG = 12.0
DEFAULT_MAX_CANDIDATES = 42


@dataclass
class ViewFrame:
    path: Path
    frame_index: int
    bucket_deg: float
    yaw_deg: float
    pitch_deg: float
    roll_deg: float
    sharpness: float
    landmarks: np.ndarray  # (68, 2) in the coords of the written file
    width: int
    height: int


@dataclass
class OrbitSelection:
    views: list[ViewFrame]
    hero_index: int
    coverage_deg: float
    warnings: list[str]
    frames_scanned: int
    faces_found: int

    @property
    def hero(self) -> ViewFrame:
        return self.views[self.hero_index]


def _write_view(
    frame_bgr: np.ndarray,
    landmarks: FaceLandmarks,
    destination: Path,
    max_size: int | None,
) -> tuple[Path, np.ndarray, int, int]:
    """Write a frame, scaling landmarks to match if the image is resized."""
    height, width = frame_bgr.shape[:2]
    points = landmarks.points
    if max_size is not None and max(height, width) > max_size:
        scale = max_size / float(max(height, width))
        frame_bgr = cv2.resize(
            frame_bgr,
            (int(round(width * scale)), int(round(height * scale))),
            interpolation=cv2.INTER_AREA,
        )
        points = points * scale
        height, width = frame_bgr.shape[:2]

    cv2.imwrite(str(destination), frame_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 95])
    return destination, points.astype(np.float32), width, height


def select_orbit_views(
    video_path: str | Path,
    output_dir: str | Path,
    *,
    buckets: tuple[float, ...] = DEFAULT_YAW_BUCKETS,
    tolerance_deg: float = BUCKET_TOLERANCE_DEG,
    max_candidates: int = DEFAULT_MAX_CANDIDATES,
    view_size: int = 1280,
    hero_size: int | None = None,
) -> OrbitSelection:
    """
    Scan the video once and keep the sharpest frame per yaw bucket.

    The frame nearest yaw 0 is the hero view and is written without downscaling
    (``hero_size=None``) because it is the image the 2D before/after warps.
    """
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    capture = cv2.VideoCapture(str(video_path))
    if not capture.isOpened():
        raise RuntimeError(f"Could not open video: {video_path}")

    total = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    if total <= 0:
        # Browser-recorded WebM often reports 0; count via grab so we can
        # space max_candidates evenly across the whole orbit.
        counted = 0
        while capture.grab():
            counted += 1
        total = counted
        capture.release()
        capture = cv2.VideoCapture(str(video_path))
        if not capture.isOpened():
            raise RuntimeError(f"Could not reopen video: {video_path}")

    stride = max(1, total // max_candidates) if total > 0 else 4

    # Sequential decode only: seeking in browser-recorded WebM is unreliable.
    # bucket -> (score, sharpness, frame, landmarks, frame_index)
    best: dict[float, tuple[float, float, np.ndarray, FaceLandmarks, int]] = {}
    scanned = 0
    faces_found = 0
    frame_index = -1

    try:
        while True:
            ok, frame = capture.read()
            if not ok or frame is None:
                break
            frame_index += 1
            if frame_index % stride != 0:
                continue
            scanned += 1
            if scanned > max_candidates:
                break

            landmarks = detect_landmarks(frame)
            if landmarks is None:
                continue
            faces_found += 1

            bucket = min(buckets, key=lambda b: abs(landmarks.yaw_deg - b))
            offset = abs(landmarks.yaw_deg - bucket)
            if offset > tolerance_deg:
                continue

            sharpness = face_sharpness(frame, landmarks.bbox)
            # Prefer sharp frames, and among equals the one closest to the
            # bucket centre so coverage stays evenly spaced.
            score = sharpness * (1.0 - 0.4 * offset / tolerance_deg)
            current = best.get(bucket)
            if current is None or score > current[0]:
                best[bucket] = (score, sharpness, frame.copy(), landmarks, frame_index)
    finally:
        capture.release()

    if not best:
        raise RuntimeError(
            "No frames with a detectable face. Record again with the face "
            "filling the frame in even lighting."
        )

    ordered = sorted(best.items(), key=lambda item: item[0])
    views: list[ViewFrame] = []
    frontal_bucket = min(best.keys(), key=abs)

    for slot, (bucket, (_score, sharpness, frame, landmarks, index)) in enumerate(ordered):
        is_hero = bucket == frontal_bucket
        name = f"view_{slot:02d}_yaw{int(round(bucket)):+03d}.jpg"
        path, points, width, height = _write_view(
            frame,
            landmarks,
            output_dir / name,
            hero_size if is_hero else view_size,
        )
        views.append(
            ViewFrame(
                path=path,
                frame_index=index,
                bucket_deg=bucket,
                yaw_deg=landmarks.yaw_deg,
                pitch_deg=landmarks.pitch_deg,
                roll_deg=landmarks.roll_deg,
                sharpness=sharpness,
                landmarks=points,
                width=width,
                height=height,
            )
        )

    hero_index = next(
        i for i, view in enumerate(views) if view.bucket_deg == frontal_bucket
    )

    yaws = [view.yaw_deg for view in views]
    coverage = float(max(yaws) - min(yaws))

    warnings: list[str] = []
    if len(views) < 3:
        warnings.append(
            f"Only {len(views)} distinct head angles found — turn more slowly "
            "through a wider left→front→right arc for a better fit."
        )
    if coverage < MIN_USEFUL_COVERAGE_DEG:
        warnings.append(
            f"Head rotation covered only {coverage:.0f}° — aim for at least "
            f"{MIN_USEFUL_COVERAGE_DEG:.0f}° left-to-right so both cheeks are seen. "
            "Keep the chin level; nodding up/down is not required."
        )
    if abs(views[hero_index].yaw_deg) > FRONTAL_TOLERANCE_DEG:
        warnings.append(
            "No straight-on frame was captured, so the before/after photo will "
            "be taken from an angle."
        )
    if faces_found < max(3, scanned // 8):
        warnings.append(
            "Few sharp face frames were found — use brighter light, fill the "
            "frame with the face, and turn more slowly to reduce blur."
        )

    return OrbitSelection(
        views=views,
        hero_index=hero_index,
        coverage_deg=coverage,
        warnings=warnings,
        frames_scanned=scanned,
        faces_found=faces_found,
    )


def _detect_faces(gray: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Return list of (x, y, w, h). Supports OpenCV 4 cascades and OpenCV 5 YuNet."""
    if hasattr(cv2, "CascadeClassifier") and hasattr(cv2, "data"):
        cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        face_cascade = cv2.CascadeClassifier(cascade_path)
        if not face_cascade.empty():
            faces = face_cascade.detectMultiScale(
                gray, scaleFactor=1.1, minNeighbors=4, minSize=(80, 80)
            )
            return [(int(x), int(y), int(w), int(h)) for (x, y, w, h) in faces]

    create = getattr(cv2, "FaceDetectorYN_create", None)
    if create is not None:
        model_candidates = [
            Path(__file__).resolve().parents[1] / "models" / "face_detection_yunet_2023mar.onnx",
            Path(r"C:\elviora-tools") / "face_detection_yunet_2023mar.onnx",
        ]
        for model in model_candidates:
            if not model.is_file():
                continue
            h, w = gray.shape[:2]
            detector = create(str(model), "", (w, h), 0.7, 0.3, 5000)
            bgr = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
            _, faces = detector.detect(bgr)
            if faces is None:
                return []
            return [(int(f[0]), int(f[1]), int(f[2]), int(f[3])) for f in faces]

    return []


def extract_keyframes(
    video_path: str | Path,
    output_dir: str | Path,
    *,
    max_frames: int = 48,
    min_laplacian: float = 40.0,
    target_size: int = 1280,
) -> list[Path]:
    """Sharpness-ranked frame dump. Used by the legacy photogrammetry path."""
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError(f"Could not open video: {video_path}")

    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    if total <= 0:
        frames_bgr: list[np.ndarray] = []
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            frames_bgr.append(frame)
        cap.release()
        if not frames_bgr:
            raise RuntimeError("Video contained no frames.")
        indices = np.linspace(
            0,
            len(frames_bgr) - 1,
            num=min(max_frames * 2, len(frames_bgr)),
            dtype=int,
        )
        sampled = [frames_bgr[i] for i in indices]
    else:
        sample_count = min(max_frames * 3, total)
        indices = np.linspace(0, total - 1, num=sample_count, dtype=int)
        sampled = []
        for idx in indices:
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
            ok, frame = cap.read()
            if ok and frame is not None:
                sampled.append(frame)
        cap.release()

    scored: list[tuple[float, int]] = []
    for i, frame in enumerate(sampled):
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        sharp = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        if sharp < min_laplacian:
            continue
        faces = _detect_faces(gray)
        if not faces:
            score = sharp * 0.25
        else:
            areas = [w * h for (_x, _y, w, h) in faces]
            score = sharp + max(areas) * 0.001
        scored.append((score, i))

    if not scored:
        step = max(1, len(sampled) // max_frames)
        kept = sampled[::step][:max_frames]
    else:
        scored.sort(key=lambda t: t[0], reverse=True)
        top = scored[: max_frames * 2]
        top.sort(key=lambda t: t[1])
        if len(top) > max_frames:
            pick = np.linspace(0, len(top) - 1, num=max_frames, dtype=int)
            top = [top[i] for i in pick]
        kept = [sampled[i] for _score, i in top]

    if len(kept) < 5:
        step = max(1, len(sampled) // max_frames)
        kept = sampled[::step][:max_frames]

    written: list[Path] = []
    for i, frame in enumerate(kept):
        h, w = frame.shape[:2]
        scale = min(1.0, target_size / max(h, w))
        if scale < 1.0:
            frame = cv2.resize(
                frame, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA
            )
        out = output_dir / f"frame_{i:04d}.jpg"
        cv2.imwrite(str(out), frame, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
        written.append(out)

    if len(written) < 5:
        raise RuntimeError(
            f"Only extracted {len(written)} keyframes; need a longer, sharper orbit video."
        )

    return written


def pick_frontal_frame(image_paths: list[Path]) -> Path:
    """Heuristic: frame with largest detected face area is usually near-frontal."""
    best_path = image_paths[len(image_paths) // 2]
    best_area = -1
    for path in image_paths:
        img = cv2.imread(str(path))
        if img is None:
            continue
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        faces = _detect_faces(gray)
        if not faces:
            continue
        area = max(w * h for (_x, _y, w, h) in faces)
        if area > best_area:
            best_area = area
            best_path = path
    return best_path
