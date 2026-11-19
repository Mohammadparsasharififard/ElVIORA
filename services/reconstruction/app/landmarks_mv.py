"""
Multi-view 2D landmark detection and coarse head-pose estimation.

Everything downstream speaks the 68-point iBUG layout because DECA ships
``landmark_embedding.npy``, which maps exactly those 68 points onto FLAME
vertices. That makes the reprojection term in ``flame_fit`` exact instead of
an approximation through some other landmark convention.

Primary backend is face_alignment (FAN), which predicts iBUG 68 natively.
MediaPipe FaceMesh is the fallback and its 468/478 points are subsampled to
the same 68 slots.
"""

from __future__ import annotations

import math
import os
import threading
from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np

# MediaPipe FaceMesh index for each iBUG 68 slot.
MEDIAPIPE_TO_IBUG68: tuple[int, ...] = (
    # jaw contour 0-16 (subject right -> subject left)
    127, 234, 132, 58, 172, 136, 150, 176, 152, 400, 379, 365, 397, 288, 361, 454, 356,
    # right eyebrow 17-21
    70, 63, 105, 66, 107,
    # left eyebrow 22-26
    336, 296, 334, 293, 300,
    # nose bridge 27-30
    168, 197, 5, 4,
    # nose base 31-35
    75, 97, 2, 326, 305,
    # right eye 36-41
    33, 160, 158, 133, 153, 144,
    # left eye 42-47
    362, 385, 387, 263, 373, 380,
    # outer lips 48-59
    61, 39, 37, 0, 267, 269, 291, 405, 314, 17, 84, 181,
    # inner lips 60-67
    78, 82, 13, 312, 308, 317, 14, 87,
)

JAW = slice(0, 17)
RIGHT_BROW = slice(17, 22)
LEFT_BROW = slice(22, 27)
NOSE_BRIDGE = slice(27, 31)
NOSE_BASE = slice(31, 36)
RIGHT_EYE = slice(36, 42)
LEFT_EYE = slice(42, 48)
OUTER_LIPS = slice(48, 60)
INNER_LIPS = slice(60, 68)

# Nose-tip depth over half face width. Sets the yaw sensitivity of the
# projected-ratio estimate; see estimate_pose.
_NOSE_DEPTH_RATIO = 0.62


@dataclass
class FaceLandmarks:
    points: np.ndarray  # (68, 2) float32, pixel coords in the source frame
    bbox: tuple[float, float, float, float]  # x, y, w, h
    yaw_deg: float
    pitch_deg: float
    roll_deg: float
    backend: str


class _FanBackend:
    name = "face_alignment"

    def __init__(self) -> None:
        import face_alignment
        import torch

        # Windows has no Triton; keep FAN in eager mode even if a future
        # face_alignment release ignores compile=False.
        os.environ.setdefault("TORCHDYNAMO_DISABLE", "1")
        try:
            import torch._dynamo

            torch._dynamo.config.suppress_errors = True
        except Exception:
            pass

        landmarks_type = getattr(face_alignment, "LandmarksType", None)
        if landmarks_type is None:
            raise RuntimeError("face_alignment has no LandmarksType")
        # The enum member was renamed between 1.3 and 1.4.
        kind = getattr(landmarks_type, "TWO_D", None) or getattr(landmarks_type, "_2D")

        device = "cuda" if torch.cuda.is_available() else "cpu"
        # torch.compile defaults to the inductor backend, which needs Triton.
        # Triton is not usable on Windows, and face_alignment keeps the broken
        # compiled module even after the warmup fails — so disable it outright.
        try:
            self._fa = face_alignment.FaceAlignment(
                kind, device=device, flip_input=False, compile=False
            )
        except TypeError:
            # Older face_alignment builds have no compile= kwarg.
            self._fa = face_alignment.FaceAlignment(
                kind, device=device, flip_input=False
            )

    def detect(self, frame_bgr: np.ndarray) -> np.ndarray | None:
        rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
        found = self._fa.get_landmarks_from_image(rgb)
        if not found:
            return None
        # Largest face wins.
        best = max(found, key=lambda p: np.ptp(p[:, 0]) * np.ptp(p[:, 1]))
        return np.asarray(best, dtype=np.float32)[:68, :2]


class _MediapipeBackend:
    name = "mediapipe"

    def __init__(self) -> None:
        import mediapipe as mp

        if hasattr(mp, "solutions") and hasattr(mp.solutions, "face_mesh"):
            self._mode = "legacy"
            self._mesh = mp.solutions.face_mesh.FaceMesh(
                static_image_mode=True,
                max_num_faces=1,
                refine_landmarks=True,
                min_detection_confidence=0.4,
            )
        else:
            self._mode = "tasks"
            from mediapipe.tasks import python as mp_python
            from mediapipe.tasks.python import vision

            task_path = os.path.abspath(
                os.path.join(
                    os.path.dirname(__file__), "..", "..", "..", "public", "mediapipe", "face_landmarker.task"
                )
            )
            if not os.path.exists(task_path):
                task_path = r"D:\ElVIORA\public\mediapipe\face_landmarker.task"
            base_options = mp_python.BaseOptions(model_asset_path=task_path)
            options = vision.FaceLandmarkerOptions(
                base_options=base_options,
                output_face_blendshapes=False,
                num_faces=1,
            )
            self._landmarker = vision.FaceLandmarker.create_from_options(options)

    def detect(self, frame_bgr: np.ndarray) -> np.ndarray | None:
        height, width = frame_bgr.shape[:2]
        rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
        if getattr(self, "_mode", "legacy") == "legacy":
            result = self._mesh.process(rgb)
            if not result.multi_face_landmarks:
                return None
            dense = result.multi_face_landmarks[0].landmark
        else:
            import mediapipe as mp

            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            result = self._landmarker.detect(mp_image)
            if not result.face_landmarks:
                return None
            dense = result.face_landmarks[0]
        points = np.empty((68, 2), dtype=np.float32)
        for slot, source in enumerate(MEDIAPIPE_TO_IBUG68):
            landmark = dense[source]
            points[slot, 0] = landmark.x * width
            points[slot, 1] = landmark.y * height
        return points


_backend: Any = None
_backend_error: str | None = None
_backend_lock = threading.Lock()


def _get_backend() -> Any:
    global _backend, _backend_error

    with _backend_lock:
        if _backend is not None or _backend_error is not None:
            if _backend is None:
                raise RuntimeError(_backend_error or "no landmark backend")
            return _backend

        failures: list[str] = []
        for factory in (_FanBackend, _MediapipeBackend):
            try:
                _backend = factory()
                return _backend
            except Exception as exc:  # noqa: BLE001 - report all, try next
                failures.append(f"{factory.name}: {exc}")

        _backend_error = "no landmark backend available (" + "; ".join(failures) + ")"
        raise RuntimeError(_backend_error)


def get_landmark_status() -> dict[str, Any]:
    try:
        backend = _get_backend()
        return {"landmarkBackend": backend.name, "landmarkOk": True}
    except Exception as exc:  # noqa: BLE001
        return {"landmarkBackend": None, "landmarkOk": False, "landmarkError": str(exc)}


def estimate_pose(points: np.ndarray) -> tuple[float, float, float]:
    """
    Coarse yaw/pitch/roll in degrees from the 68 points.

    Yaw comes from how far the nose tip sits between the two jaw contour ends,
    measured along the eye axis so it survives head roll. Under orthographic
    projection that ratio equals (nose_depth / half_face_width) * tan(yaw),
    hence the arctan and the _NOSE_DEPTH_RATIO constant.

    Positive yaw means the nose points toward image-right, i.e. the subject
    turned to their own left and their left cheek is the receding side.
    """
    right_eye = points[RIGHT_EYE].mean(axis=0)
    left_eye = points[LEFT_EYE].mean(axis=0)
    axis = left_eye - right_eye
    axis_len = float(np.linalg.norm(axis))
    if axis_len < 1e-6:
        return 0.0, 0.0, 0.0
    axis = axis / axis_len
    perpendicular = np.array([-axis[1], axis[0]], dtype=np.float32)

    origin = (right_eye + left_eye) / 2.0

    def along(point: np.ndarray) -> float:
        return float(np.dot(point - origin, axis))

    def across(point: np.ndarray) -> float:
        return float(np.dot(point - origin, perpendicular))

    nose_tip = points[30]
    to_right_end = along(nose_tip) - along(points[0])
    to_left_end = along(points[16]) - along(nose_tip)
    total = to_right_end + to_left_end
    if abs(total) < 1e-6:
        yaw = 0.0
    else:
        ratio = (to_right_end - to_left_end) / total
        yaw = math.degrees(math.atan(ratio / _NOSE_DEPTH_RATIO))

    # Pitch: eye-line to nose base versus nose base to chin, same idea.
    upper = abs(across(points[33]) - across(origin))
    lower = abs(across(points[8]) - across(points[33]))
    if upper + lower < 1e-6:
        pitch = 0.0
    else:
        pitch = math.degrees(math.atan(((lower - upper * 1.55) / (lower + upper)) / 0.5))

    roll = math.degrees(math.atan2(float(axis[1]), float(axis[0])))

    return (
        float(np.clip(yaw, -89.0, 89.0)),
        float(np.clip(pitch, -60.0, 60.0)),
        float(roll),
    )


def landmarks_bbox(points: np.ndarray) -> tuple[float, float, float, float]:
    min_xy = points.min(axis=0)
    max_xy = points.max(axis=0)
    return (
        float(min_xy[0]),
        float(min_xy[1]),
        float(max_xy[0] - min_xy[0]),
        float(max_xy[1] - min_xy[1]),
    )


def detect_landmarks(
    frame_bgr: np.ndarray,
    *,
    detect_width: int = 640,
) -> FaceLandmarks | None:
    """
    Detect 68 landmarks in a BGR frame. Detection runs on a downscaled copy for
    speed; coordinates are returned in full-frame pixels.
    """
    backend = _get_backend()

    height, width = frame_bgr.shape[:2]
    scale = 1.0
    working = frame_bgr
    if width > detect_width:
        scale = detect_width / float(width)
        working = cv2.resize(
            frame_bgr,
            (detect_width, max(1, int(round(height * scale)))),
            interpolation=cv2.INTER_AREA,
        )

    points = backend.detect(working)
    if points is None:
        return None

    if scale != 1.0:
        points = points / scale

    yaw, pitch, roll = estimate_pose(points)
    return FaceLandmarks(
        points=points.astype(np.float32),
        bbox=landmarks_bbox(points),
        yaw_deg=yaw,
        pitch_deg=pitch,
        roll_deg=roll,
        backend=backend.name,
    )


def face_sharpness(frame_bgr: np.ndarray, bbox: tuple[float, float, float, float]) -> float:
    """Laplacian variance restricted to the face box, so background clutter
    cannot make a blurry face look sharp."""
    height, width = frame_bgr.shape[:2]
    x, y, w, h = bbox
    left = int(max(0, x))
    top = int(max(0, y))
    right = int(min(width, x + w))
    bottom = int(min(height, y + h))
    if right - left < 16 or bottom - top < 16:
        return 0.0
    patch = frame_bgr[top:bottom, left:right]
    gray = cv2.cvtColor(patch, cv2.COLOR_BGR2GRAY)
    # Normalize by face size so bigger faces are not automatically "sharper".
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())
