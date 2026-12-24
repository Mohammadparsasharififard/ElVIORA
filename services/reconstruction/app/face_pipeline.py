"""
The reconstruction pipeline.

Orbit video or loose photos in, one fitted head with a real UV atlas out:

    frames -> landmarks -> multi-view FLAME fit -> detail normals ->
    texture bake -> export

Both entry points share everything after landmark detection, so a three-photo
capture and a seven-view orbit differ only in how many views the fitter sees.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Callable, Literal

import cv2
import numpy as np
from PIL import Image

from app.detail_normals import build_detail_maps
from app.flame_fit import FitResult, ViewInput, fit_views, views_from_pil_images
from app.frame_extract import select_orbit_views
from app.mesh_export import fitted_mesh_to_response
from app.uv_bake import bake_texture, fallback_normal_from_albedo, unwrap
from app.uv_raster import DEFAULT_ATLAS_SIZE

ProgressFn = Callable[[float, str, str], None]

HERO_PHOTO_MAX_SIZE = 1600
SOURCE_MULTIVIEW = "flame_multiview"
SOURCE_PREVIEW = "flame_preview"

QualityTier = Literal["fast", "quality"]

# Interactive default: good enough for consultation, cheap enough for one GPU.
FAST_ATLAS_SIZE = 1024
FAST_POSE_ITERATIONS = 80
FAST_JOINT_ITERATIONS = 160

# Orbit final pass: sharper texture closer to the capture still.
QUALITY_ATLAS_SIZE = 2048
QUALITY_POSE_ITERATIONS = 220
QUALITY_JOINT_ITERATIONS = 400

# Facial-head interactive default: denser yaw samples for side coverage.
INTERACTIVE_YAW_BUCKETS: tuple[float, ...] = (
    -80.0,
    -60.0,
    -40.0,
    -20.0,
    0.0,
    20.0,
    40.0,
    60.0,
    80.0,
)
INTERACTIVE_MAX_CANDIDATES = 56

# Wider orbit when the user opts into full-head capture. Without HQ
# photogrammetry this still cannot photograph a true occiput — it only
# constrains more of the sides/neck for the FLAME fit.
FULL_HEAD_YAW_BUCKETS: tuple[float, ...] = (
    -135.0,
    -90.0,
    -70.0,
    -45.0,
    -22.0,
    0.0,
    22.0,
    45.0,
    70.0,
    90.0,
    135.0,
    180.0,
)
FULL_HEAD_MAX_CANDIDATES = 72


def _tier_settings(quality: QualityTier) -> tuple[int, int, int, bool]:
    if quality == "quality":
        return (
            QUALITY_ATLAS_SIZE,
            QUALITY_POSE_ITERATIONS,
            QUALITY_JOINT_ITERATIONS,
            True,
        )
    return FAST_ATLAS_SIZE, FAST_POSE_ITERATIONS, FAST_JOINT_ITERATIONS, False


def _hero_photo(fit: FitResult) -> tuple[Image.Image, dict[str, Any]]:
    """
    Hero frame plus the camera that projects the mesh onto it.

    The frame is capped in size and the camera's crop box is rescaled to match,
    so the frontend can warp the photo without knowing the original resolution.
    """
    hero = fit.hero
    rgb = hero.image_rgb
    height, width = rgb.shape[:2]

    scale = 1.0
    if max(width, height) > HERO_PHOTO_MAX_SIZE:
        scale = HERO_PHOTO_MAX_SIZE / float(max(width, height))
        rgb = cv2.resize(
            rgb,
            (int(round(width * scale)), int(round(height * scale))),
            interpolation=cv2.INTER_AREA,
        )

    transform = fit.hero_transform
    crop = dict(transform["crop"])
    camera = {
        "scale": transform["scale"],
        "rotation": transform["rotation"],
        "translation": transform["translation"],
        "cam": transform["cam"],
        "crop": {
            "left": crop["left"] * scale,
            "top": crop["top"] * scale,
            "size": crop["size"] * scale,
        },
        "imageWidth": int(rgb.shape[1]),
        "imageHeight": int(rgb.shape[0]),
    }
    return Image.fromarray(rgb), camera


def reconstruct_from_views(
    views: list[ViewInput],
    *,
    progress: ProgressFn | None = None,
    atlas_size: int | None = None,
    warnings: list[str] | None = None,
    extras: dict[str, Any] | None = None,
    source: str = SOURCE_MULTIVIEW,
    pose_iterations: int | None = None,
    joint_iterations: int | None = None,
    quality: QualityTier = "fast",
    include_detail: bool | None = None,
) -> dict[str, Any]:
    def report(fraction: float, stage: str, message: str) -> None:
        if progress:
            progress(fraction, stage, message)

    tier_atlas, tier_pose, tier_joint, tier_detail = _tier_settings(quality)
    atlas_size = atlas_size or tier_atlas
    pose_iterations = pose_iterations if pose_iterations is not None else tier_pose
    joint_iterations = (
        joint_iterations if joint_iterations is not None else tier_joint
    )
    if include_detail is None:
        include_detail = tier_detail

    fit = fit_views(
        views,
        progress=progress,
        pose_iterations=pose_iterations,
        joint_iterations=joint_iterations,
    )
    topology = unwrap(fit)

    report(0.45, "texture", "Preparing the UV atlas")
    bake = bake_texture(
        fit,
        topology,
        atlas_size=atlas_size,
        progress=progress,
        prior_texture=_prior_texture_path(),
    )

    normal_map: np.ndarray | None = None
    wrinkle_map: np.ndarray | None = None
    if include_detail:
        report(0.9, "detail", "Adding pores and fine creases")
        try:
            normal_map, wrinkle_map = build_detail_maps(
                fit.codedict,
                bake.position_map,
                fit.normalize_scale,
                strength=1.4,
                micro_strength=0.24,
            )
        except Exception as exc:  # noqa: BLE001
            report(0.9, "detail", f"Skipped fine detail: {exc}")
    else:
        report(0.9, "detail", "Skipping fine detail for speed")

    # Quality exports always carry a normal map (DECA or albedo fallback).
    # Still-image (fast) requests get the albedo fallback too: the 3D viewer
    # lights the mesh with a normal map in every mode, and a missing normal
    # map on stills silently downgraded the rendered material.
    if normal_map is None:
        normal_map = fallback_normal_from_albedo(bake.albedo)

    report(0.95, "export", "Packing the model")
    hero_image, hero_camera = _hero_photo(fit)

    vertices = fit.canonical_vertices[topology.source_index]

    combined_warnings = list(warnings or [])
    if bake.coverage < 0.55:
        combined_warnings.append(
            f"Only {bake.coverage * 100:.0f}% of the head was actually "
            "photographed; the rest is filled in. Capture more side angles "
            "for sharper cheek and temple detail."
        )
    if fit.mean_landmark_error_px > 6.0:
        combined_warnings.append(
            "The head shape fit is loose — re-record with a slower turn and "
            "a neutral expression."
        )

    return fitted_mesh_to_response(
        vertices=vertices,
        uvs=topology.uvs,
        indices=topology.faces.astype(np.uint32),
        source_index=topology.source_index.astype(np.uint32),
        albedo=bake.albedo,
        normal_map=normal_map,
        roughness_map=bake.roughness,
        ao_map=bake.ao,
        wrinkle_map=wrinkle_map,
        hero_photo=hero_image,
        hero_camera=hero_camera,
        mm_per_unit=fit.mm_per_unit,
        source=source,
        extras={
            "atlasSize": bake.atlas_size,
            "quality": quality,
            "textureCoverage": round(bake.coverage, 4),
            "landmarkErrorPx": round(fit.mean_landmark_error_px, 2),
            "viewCount": len(fit.views),
            "views": [
                {
                    "label": view.label,
                    "yawDeg": round(view.yaw_deg, 1),
                    "errorPx": round(view.landmark_error_px, 2),
                    "coverage": round(coverage, 4),
                }
                for view, coverage in zip(fit.views, bake.per_view_coverage)
            ],
            "captureWarnings": combined_warnings,
            **(extras or {}),
        },
    )


def reconstruct_orbit_video(
    video_path: str | Path,
    work_dir: str | Path,
    *,
    progress: ProgressFn | None = None,
    atlas_size: int | None = None,
    quality: QualityTier = "quality",
    selection: Any | None = None,
    yaw_buckets: tuple[float, ...] | None = None,
    max_candidates: int | None = None,
) -> dict[str, Any]:
    def report(fraction: float, stage: str, message: str) -> None:
        if progress:
            progress(fraction, stage, message)

    work_dir = Path(work_dir)
    buckets = yaw_buckets or INTERACTIVE_YAW_BUCKETS
    candidates = max_candidates or INTERACTIVE_MAX_CANDIDATES
    if selection is None:
        report(0.03, "frames", "Finding the sharpest frame at each head angle")
        selection = select_orbit_views(
            video_path,
            work_dir / "views",
            buckets=buckets,
            max_candidates=candidates,
        )

    views = [
        ViewInput(
            image_rgb=cv2.cvtColor(cv2.imread(str(view.path)), cv2.COLOR_BGR2RGB),
            landmarks=view.landmarks,
            yaw_deg=view.yaw_deg,
            sharpness=view.sharpness,
            label=f"yaw{int(round(view.bucket_deg)):+d}",
            path=view.path,
        )
        for view in selection.views
    ]

    report(
        0.08,
        "frames",
        f"Using {len(views)} view(s) spanning {selection.coverage_deg:.0f}° of rotation",
    )

    return reconstruct_from_views(
        views,
        progress=progress,
        atlas_size=atlas_size,
        quality=quality,
        warnings=selection.warnings,
        extras={
            "coverageDeg": round(selection.coverage_deg, 1),
            "framesScanned": selection.frames_scanned,
            "facesFound": selection.faces_found,
        },
    )


def reconstruct_still_images(
    front: Image.Image,
    left_profile: Image.Image | None = None,
    right_profile: Image.Image | None = None,
    *,
    progress: ProgressFn | None = None,
    atlas_size: int | None = None,
    quality: QualityTier = "fast",
) -> dict[str, Any]:
    images = [front]
    labels = ["front"]
    if left_profile is not None:
        images.append(left_profile)
        labels.append("left_profile")
    if right_profile is not None:
        images.append(right_profile)
        labels.append("right_profile")

    views = views_from_pil_images(images, labels)
    if not views:
        raise RuntimeError(
            "No face was found in the uploaded photo. Use a clear, front-facing "
            "portrait with the whole face visible."
        )

    warnings: list[str] = []
    if len(views) < len(images):
        warnings.append("Some uploaded photos had no detectable face and were skipped.")
    if len(views) == 1:
        warnings.append(
            "Only one photo was used, so the sides of the head are estimated. "
            "Record an orbit video for a fully photographed head."
        )

    return reconstruct_from_views(
        views,
        progress=progress,
        atlas_size=atlas_size,
        quality=quality,
        warnings=warnings,
    )


def reconstruct_preview(image: Image.Image) -> dict[str, Any]:
    """Single-view fast run, used to put something on screen while the full
    orbit fit is still working."""
    views = views_from_pil_images([image], ["preview"])
    if not views:
        raise RuntimeError("No face detected in the preview frame.")
    return reconstruct_from_views(
        views,
        quality="fast",
        source=SOURCE_PREVIEW,
        warnings=["Quick preview — the full model is still processing."],
    )


def _prior_texture_path() -> Path | None:
    """DECA's mean face texture, kept as a last-resort fill."""
    from app.deca_service import _site_packages_data_dir

    candidates = [
        Path(_site_packages_data_dir()) / "mean_texture.jpg",
        Path(os.environ.get("DECA_MODEL_PATH", "/models/DECA")) / "mean_texture.jpg",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None
