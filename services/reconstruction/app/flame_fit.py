"""
Multi-view FLAME fitting.

Fits one shared identity (shape, expression, jaw) plus a per-view rigid pose and
orthographic camera to 68-point landmarks observed across several views of the
same face. This replaces single-image DECA inference as the geometry source.

The second output matters as much as the mesh: a calibrated camera for every
input frame. Without it there is no way to project image pixels into a UV atlas
(texture baking) or to project a mesh edit back into the patient's photograph
(the 2D before/after).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

import cv2
import numpy as np
from PIL import Image

from app.landmarks_mv import detect_landmarks

ProgressFn = Callable[[float, str, str], None]

CROP_SIZE = 224
# DECA's own preprocessing constants; the encoder is sensitive to framing.
DECA_BBOX_PAD = 1.1
DECA_CROP_SCALE = 1.25

# Average adult interpupillary distance, used to put the model into millimetres
# so filler volumes in mL mean something physical.
REFERENCE_IPD_MM = 63.0


@dataclass
class ViewInput:
    image_rgb: np.ndarray  # (H, W, 3) uint8
    landmarks: np.ndarray  # (68, 2) pixels in image_rgb
    yaw_deg: float = 0.0
    sharpness: float = 1.0
    label: str = ""
    path: Path | None = None


@dataclass
class FittedView:
    image_rgb: np.ndarray
    posed_vertices: np.ndarray  # (N, 3) in FLAME units, as seen by this view
    cam: np.ndarray  # (3,) orthographic [scale, tx, ty]
    crop: dict[str, float]  # left, top, size, cropSize
    yaw_deg: float
    sharpness: float
    landmark_error_px: float
    label: str = ""


@dataclass
class FitResult:
    canonical_vertices: np.ndarray  # (N, 3) centred, unit max radius
    flame_faces: np.ndarray  # (F, 3) int32, FLAME vertex indices
    uvcoords: np.ndarray  # (Nuv, 2)
    uvfaces: np.ndarray  # (F, 3) int32, UV indices
    views: list[FittedView]
    hero_index: int
    mm_per_unit: float
    normalize_scale: float
    normalize_center: np.ndarray
    hero_transform: dict[str, Any]
    mean_landmark_error_px: float
    codedict: dict[str, Any] = field(default_factory=dict)

    @property
    def hero(self) -> FittedView:
        return self.views[self.hero_index]


def _make_crop(
    image_rgb: np.ndarray, points: np.ndarray
) -> tuple[np.ndarray, np.ndarray, dict[str, float]]:
    """
    Square, landmark-centred crop matching DECA's training preprocessing.

    Border replication rather than clipping keeps the framing correct when the
    face sits near an image edge; clipping would shift the crop and degrade the
    encoder's estimate.
    """
    min_x, min_y = points.min(axis=0)
    max_x, max_y = points.max(axis=0)
    old_size = (max_x - min_x + max_y - min_y) / 2.0 * DECA_BBOX_PAD
    center_x = max_x - (max_x - min_x) / 2.0
    center_y = max_y - (max_y - min_y) / 2.0

    size = float(old_size * DECA_CROP_SCALE)
    left = float(center_x - size / 2.0)
    top = float(center_y - size / 2.0)
    scale = CROP_SIZE / size

    matrix = np.array(
        [[scale, 0.0, -left * scale], [0.0, scale, -top * scale]], dtype=np.float32
    )
    crop = cv2.warpAffine(
        image_rgb,
        matrix,
        (CROP_SIZE, CROP_SIZE),
        flags=cv2.INTER_AREA if scale < 1.0 else cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REPLICATE,
    )
    points_crop = (points - np.array([left, top], dtype=np.float32)) * scale
    meta = {
        "left": left,
        "top": top,
        "size": size,
        "cropSize": float(CROP_SIZE),
        "imageWidth": float(image_rgb.shape[1]),
        "imageHeight": float(image_rgb.shape[0]),
    }
    return crop, points_crop.astype(np.float32), meta


def _landmark_weights(yaw_deg: float) -> np.ndarray:
    """
    Per-landmark reliability for one view.

    The jaw contour is always soft because those points slide along the
    silhouette rather than marking anatomy. Beyond ~15 degrees of yaw the
    receding half of the face is guessed by the detector, so it is faded out.
    """
    weights = np.ones(68, dtype=np.float32)
    weights[0:17] = 0.45  # jaw contour
    weights[17:27] = 0.70  # eyebrows
    weights[27:36] = 1.60  # nose, the most reliable rigid cue
    weights[36:48] = 1.50  # eyes
    weights[48:68] = 1.10  # mouth

    turn = (abs(yaw_deg) - 15.0) / 30.0
    if turn > 0.0:
        fade = float(np.clip(1.0 - turn, 0.05, 1.0))
        soft = float(max(fade, 0.4))
        if yaw_deg > 0.0:
            # Nose points image-right: the subject's left side is receding.
            weights[9:17] *= fade
            weights[22:27] *= soft
            weights[42:48] *= soft
        else:
            weights[0:8] *= fade
            weights[17:22] *= soft
            weights[36:42] *= soft
    return weights


def _orth_project(points, camera):
    """DECA's weak-perspective projection: scale * (xy + translation)."""
    import torch

    camera = camera.view(-1, 1, 3)
    shifted = points[:, :, :2] + camera[:, :, 1:]
    return torch.cat([shifted, points[:, :, 2:]], dim=2) * camera[:, :, 0:1]


def _similarity_transform(
    source: np.ndarray, target: np.ndarray
) -> tuple[float, np.ndarray, np.ndarray]:
    """Umeyama: least-squares scale, rotation and translation with
    scale * R @ source + t ~= target."""
    mu_source = source.mean(axis=0)
    mu_target = target.mean(axis=0)
    centered_source = source - mu_source
    centered_target = target - mu_target

    covariance = centered_source.T @ centered_target / len(source)
    u, singular, vt = np.linalg.svd(covariance)
    correction = np.eye(3)
    if np.linalg.det(vt.T @ u.T) < 0:
        correction[2, 2] = -1.0
    rotation = vt.T @ correction @ u.T

    variance = (centered_source**2).sum() / len(source)
    scale = float(np.trace(correction @ np.diag(singular)) / max(variance, 1e-12))
    translation = mu_target - scale * rotation @ mu_source
    return scale, rotation, translation


def views_from_pil_images(
    images: list[Image.Image], labels: list[str] | None = None
) -> list[ViewInput]:
    """Detect landmarks on loose photos and wrap them as fitting inputs."""
    views: list[ViewInput] = []
    for index, image in enumerate(images):
        rgb = np.asarray(image.convert("RGB"))
        found = detect_landmarks(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
        if found is None:
            continue
        views.append(
            ViewInput(
                image_rgb=rgb,
                landmarks=found.points,
                yaw_deg=found.yaw_deg,
                sharpness=1.0,
                label=(labels[index] if labels and index < len(labels) else f"view{index}"),
            )
        )
    return views


def fit_views(
    views: list[ViewInput],
    *,
    progress: ProgressFn | None = None,
    pose_iterations: int = 200,
    joint_iterations: int = 400,
) -> FitResult:
    import torch

    from app.deca_service import get_deca

    if not views:
        raise RuntimeError("No usable views: no face landmarks were detected.")

    def report(fraction: float, stage: str, message: str) -> None:
        if progress:
            progress(fraction, stage, message)

    deca = get_deca()
    device = deca.device
    flame = deca.flame

    crops: list[np.ndarray] = []
    targets: list[np.ndarray] = []
    weights: list[np.ndarray] = []
    crop_metas: list[dict[str, float]] = []

    for view in views:
        crop, points_crop, meta = _make_crop(view.image_rgb, view.landmarks)
        crops.append(np.transpose(crop.astype(np.float32) / 255.0, (2, 0, 1)))
        # Normalised crop space, y down: the convention DECA's projected
        # landmarks come back in.
        targets.append(points_crop / (CROP_SIZE / 2.0) - 1.0)
        weights.append(_landmark_weights(view.yaw_deg))
        crop_metas.append(meta)

    batch = len(views)
    images = torch.from_numpy(np.stack(crops)).float().to(device)
    target = torch.from_numpy(np.stack(targets)).float().to(device)
    weight = torch.from_numpy(np.stack(weights)).float().to(device)

    report(0.1, "encode", f"Reading {batch} view(s) with DECA")
    with torch.no_grad():
        codedict = deca.encode(images)

    # Frontal views carry the most identity information, so seed the shared
    # codes with a cosine-of-yaw weighted average.
    view_weight = torch.tensor(
        [max(0.15, math.cos(math.radians(v.yaw_deg))) for v in views],
        dtype=torch.float32,
        device=device,
    ).view(-1, 1)
    view_weight = view_weight / view_weight.sum()

    shape = (codedict["shape"] * view_weight).sum(0, keepdim=True).detach().clone()
    expression = (codedict["exp"] * view_weight).sum(0, keepdim=True).detach().clone()
    jaw = (codedict["pose"][:, 3:] * view_weight).sum(0, keepdim=True).detach().clone()
    rotation = codedict["pose"][:, :3].detach().clone()
    camera = codedict["cam"].detach().clone()

    for tensor in (shape, expression, jaw, rotation, camera):
        tensor.requires_grad_(True)

    def forward() -> tuple[Any, Any]:
        pose = torch.cat([rotation, jaw.expand(batch, -1)], dim=1)
        vertices, landmarks, _landmarks3d = flame(
            shape_params=shape.expand(batch, -1),
            expression_params=expression.expand(batch, -1),
            pose_params=pose,
        )
        projected = _orth_project(landmarks, camera)[:, :, :2]
        projected = torch.stack(
            [projected[:, :, 0], -projected[:, :, 1]], dim=2
        )
        return vertices, projected

    def landmark_loss(projected) -> Any:
        squared = ((projected - target) ** 2).sum(-1)
        return (squared * weight).sum() / weight.sum()

    report(0.15, "fitting", "Aligning head pose across views")
    pose_optimizer = torch.optim.Adam([rotation, camera], lr=0.02)
    for step in range(pose_iterations):
        pose_optimizer.zero_grad()
        _vertices, projected = forward()
        loss = landmark_loss(projected)
        loss.backward()
        pose_optimizer.step()
        if progress and step % 50 == 0:
            report(
                0.15 + 0.1 * step / max(1, pose_iterations),
                "fitting",
                "Aligning head pose across views",
            )

    report(0.25, "fitting", "Solving one head shape that fits every view")
    joint_optimizer = torch.optim.Adam(
        [
            {"params": [shape], "lr": 4e-3},
            {"params": [expression], "lr": 4e-3},
            {"params": [jaw], "lr": 2e-3},
            {"params": [rotation], "lr": 4e-3},
            {"params": [camera], "lr": 4e-3},
        ]
    )
    for step in range(joint_iterations):
        joint_optimizer.zero_grad()
        _vertices, projected = forward()
        loss = (
            landmark_loss(projected)
            + 5e-5 * (shape**2).sum()
            + 1e-4 * (expression**2).sum()
            + 1e-3 * (jaw**2).sum()
        )
        loss.backward()
        joint_optimizer.step()
        if progress and step % 80 == 0:
            report(
                0.25 + 0.15 * step / max(1, joint_iterations),
                "fitting",
                "Solving one head shape that fits every view",
            )

    report(0.4, "fitting", "Fit converged")

    with torch.no_grad():
        posed_vertices, projected = forward()
        per_view_error = (
            ((projected - target) ** 2).sum(-1).sqrt() * weight
        ).sum(1) / weight.sum(1)

        neutral_pose = torch.cat(
            [torch.zeros_like(jaw), jaw], dim=1
        )
        canonical, _lmk2d, canonical_landmarks = flame(
            shape_params=shape,
            expression_params=expression,
            pose_params=neutral_pose,
        )

    canonical_np = canonical[0].detach().cpu().numpy().astype(np.float64)
    landmarks_np = canonical_landmarks[0].detach().cpu().numpy().astype(np.float64)

    center = canonical_np.mean(axis=0)
    centered = canonical_np - center
    scale = float(np.max(np.linalg.norm(centered, axis=1)))
    if scale <= 0:
        scale = 1.0
    canonical_normalized = (centered / scale).astype(np.float32)

    right_eye = landmarks_np[36:42].mean(axis=0)
    left_eye = landmarks_np[42:48].mean(axis=0)
    ipd_units = float(np.linalg.norm(left_eye - right_eye) / scale)
    mm_per_unit = REFERENCE_IPD_MM / max(ipd_units, 1e-6)

    posed_np = posed_vertices.detach().cpu().numpy().astype(np.float64)
    camera_np = camera.detach().cpu().numpy().astype(np.float32)
    errors = per_view_error.detach().cpu().numpy()

    fitted: list[FittedView] = []
    for index, view in enumerate(views):
        # Normalised units -> crop pixels -> original pixels.
        crop_px = float(errors[index]) * (CROP_SIZE / 2.0)
        error_px = crop_px * crop_metas[index]["size"] / CROP_SIZE
        fitted.append(
            FittedView(
                image_rgb=view.image_rgb,
                posed_vertices=posed_np[index],
                cam=camera_np[index],
                crop=crop_metas[index],
                yaw_deg=view.yaw_deg,
                sharpness=view.sharpness,
                landmark_error_px=error_px,
                label=view.label,
            )
        )

    hero_index = int(np.argmin([abs(view.yaw_deg) for view in fitted]))

    hero_scale, hero_rotation, hero_translation = _similarity_transform(
        canonical_normalized.astype(np.float64), posed_np[hero_index]
    )

    uvcoords, uvfaces, flame_faces = load_topology()

    return FitResult(
        canonical_vertices=canonical_normalized,
        flame_faces=flame_faces,
        uvcoords=uvcoords,
        uvfaces=uvfaces,
        views=fitted,
        hero_index=hero_index,
        mm_per_unit=float(mm_per_unit),
        normalize_scale=scale,
        normalize_center=center.astype(np.float32),
        hero_transform={
            "scale": float(hero_scale),
            "rotation": [float(v) for v in hero_rotation.reshape(-1)],
            "translation": [float(v) for v in hero_translation],
            "cam": [float(v) for v in fitted[hero_index].cam],
            "crop": fitted[hero_index].crop,
        },
        mean_landmark_error_px=float(np.mean([v.landmark_error_px for v in fitted])),
        codedict={
            # Only what the detail decoder needs, taken from the hero view.
            "pose": torch.cat([rotation[hero_index : hero_index + 1], jaw], dim=1).detach(),
            "exp": expression.detach(),
            "detail": codedict["detail"][hero_index : hero_index + 1].detach(),
        },
    )


_TOPOLOGY: tuple[np.ndarray, np.ndarray, np.ndarray] | None = None


def load_topology() -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """UV coordinates, UV faces and vertex faces from the FLAME template OBJ."""
    global _TOPOLOGY
    if _TOPOLOGY is None:
        from decalib.utils import util

        from app.deca_service import DECA_MODEL_PATH

        topology_path = str(Path(DECA_MODEL_PATH) / "head_template.obj")
        _verts, uvcoords, faces, uvfaces = util.load_obj(topology_path)
        _TOPOLOGY = (
            uvcoords.detach().cpu().numpy().astype(np.float32)[:, :2],
            uvfaces.detach().cpu().numpy().astype(np.int32),
            faces.detach().cpu().numpy().astype(np.int32),
        )
    return _TOPOLOGY
