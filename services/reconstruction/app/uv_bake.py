"""
Multi-view projective texture baking.

This is the change that removes the "photo pasted on a head" look. Instead of
projecting one frontal image through planar UVs, every fitted view contributes
pixels to a single UV atlas, weighted by how squarely it sees each patch of skin
and whether that patch is occluded. The result is correct from every angle and,
because it lives in UV space, stays glued to the surface when procedures deform
the mesh.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import cv2
import numpy as np

from app.flame_fit import FitResult, FittedView
from app.uv_raster import (
    DEFAULT_ATLAS_SIZE,
    load_uv_raster,
    rasterize_depth,
    sample_attribute,
    unwrap_uv_mesh,
    vertex_normals,
)

ProgressFn = Callable[[float, str, str], None]

DEPTH_BUFFER_SIZE = 320
# Coverage below which we stop trusting the bake and reach for the albedo prior.
PRIOR_COVERAGE_THRESHOLD = 0.25


@dataclass
class UnwrappedTopology:
    faces: np.ndarray  # (F, 3) indices into the unwrapped vertex list
    uvs: np.ndarray  # (V, 2)
    source_index: np.ndarray  # (V,) original FLAME vertex index


@dataclass
class BakeResult:
    albedo: np.ndarray  # (R, R, 3) uint8
    roughness: np.ndarray  # (R, R) uint8
    ao: np.ndarray  # (R, R) uint8 cavity / ambient occlusion proxy
    position_map: np.ndarray  # (R, R, 3) float32, canonical space
    coverage: float  # fraction of chart texels with real observations
    per_view_coverage: list[float]
    atlas_size: int


def unwrap(fit: FitResult) -> UnwrappedTopology:
    faces, uvs, source_index = unwrap_uv_mesh(
        fit.flame_faces, fit.uvfaces, fit.uvcoords
    )
    return UnwrappedTopology(faces=faces, uvs=uvs, source_index=source_index)


def _project(vertices: np.ndarray, view: FittedView) -> np.ndarray:
    """Canonical-space vertices -> pixel coordinates in the view's own image."""
    scale, translate_x, translate_y = (float(v) for v in view.cam)
    normalized_x = scale * (vertices[:, 0] + translate_x)
    normalized_y = -scale * (vertices[:, 1] + translate_y)

    left = view.crop["left"]
    top = view.crop["top"]
    size = view.crop["size"]
    pixel_x = left + (normalized_x + 1.0) * 0.5 * size
    pixel_y = top + (normalized_y + 1.0) * 0.5 * size
    return np.stack([pixel_x, pixel_y], axis=1).astype(np.float32)


def _visibility(
    posed: np.ndarray, faces: np.ndarray, view: FittedView, position_map: np.ndarray
) -> np.ndarray:
    """
    Depth test in the view's projected space.

    Backface culling alone leaves the nose painting itself onto the far cheek at
    high yaw, which is exactly the smearing this pipeline is meant to remove.
    """
    scale, translate_x, translate_y = (float(v) for v in view.cam)
    grid_x = (scale * (posed[:, 0] + translate_x) + 1.0) * 0.5 * DEPTH_BUFFER_SIZE
    grid_y = (-scale * (posed[:, 1] + translate_y) + 1.0) * 0.5 * DEPTH_BUFFER_SIZE
    projected = np.stack([grid_x, grid_y], axis=1).astype(np.float32)

    buffer = rasterize_depth(projected, posed[:, 2], faces, DEPTH_BUFFER_SIZE)

    texel_x = (scale * (position_map[:, :, 0] + translate_x) + 1.0) * 0.5 * DEPTH_BUFFER_SIZE
    texel_y = (
        -scale * (position_map[:, :, 1] + translate_y) + 1.0
    ) * 0.5 * DEPTH_BUFFER_SIZE
    sampled = cv2.remap(
        buffer,
        texel_x.astype(np.float32),
        texel_y.astype(np.float32),
        cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=float(-1e9),
    )

    span = float(posed[:, 2].max() - posed[:, 2].min())
    tolerance = max(span * 0.02, 1e-5)
    return (position_map[:, :, 2] >= sampled - tolerance).astype(np.float32)


def _color_gain(
    color: np.ndarray, weight: np.ndarray, reference: np.ndarray, reference_weight: np.ndarray
) -> np.ndarray:
    """
    Per-channel gain aligning one view's exposure to the hero view.

    Views recorded seconds apart still differ in white balance and auto-exposure;
    without this the atlas shows lighting bands where views meet.
    """
    overlap = (weight > 0.25) & (reference_weight > 0.25)
    if overlap.sum() < 256:
        return np.ones(3, dtype=np.float32)
    mine = color[overlap].mean(axis=0)
    theirs = reference[overlap].mean(axis=0)
    gain = theirs / np.maximum(mine, 1e-3)
    return np.clip(gain, 0.7, 1.4).astype(np.float32)


def bake_texture(
    fit: FitResult,
    topology: UnwrappedTopology,
    *,
    atlas_size: int = DEFAULT_ATLAS_SIZE,
    progress: ProgressFn | None = None,
    prior_texture: Path | None = None,
) -> BakeResult:
    raster = load_uv_raster(topology.uvs, topology.faces, atlas_size)

    canonical_unwrapped = fit.canonical_vertices[topology.source_index]
    position_map_canonical = sample_attribute(
        raster, topology.faces, canonical_unwrapped
    )

    # Tighter blur keeps pores/hair edges closer to the capture still.
    blur_sigma = max(atlas_size / 160.0, 0.85)
    accumulated_weight = np.zeros((atlas_size, atlas_size, 1), dtype=np.float32)
    accumulated_low = np.zeros((atlas_size, atlas_size, 3), dtype=np.float32)
    sharp_weight = np.zeros((atlas_size, atlas_size, 1), dtype=np.float32)
    accumulated_high = np.zeros((atlas_size, atlas_size, 3), dtype=np.float32)

    max_sharpness = max((view.sharpness for view in fit.views), default=1.0) or 1.0
    hero_color: np.ndarray | None = None
    hero_weight: np.ndarray | None = None
    per_view_coverage: list[float] = [0.0] * len(fit.views)

    # Hero first: it defines the exposure every other view is matched to.
    order = [fit.hero_index] + [
        i for i in range(len(fit.views)) if i != fit.hero_index
    ]

    for step, index in enumerate(order):
        view = fit.views[index]
        if progress:
            progress(
                0.55 + 0.3 * step / max(1, len(order)),
                "texture",
                f"Painting view {step + 1} of {len(order)} into the skin atlas",
            )

        posed_unwrapped = view.posed_vertices[topology.source_index]
        normals = vertex_normals(posed_unwrapped, topology.faces)

        position_map = sample_attribute(raster, topology.faces, posed_unwrapped)
        normal_map = sample_attribute(raster, topology.faces, normals)
        lengths = np.linalg.norm(normal_map, axis=2, keepdims=True)
        normal_map = normal_map / np.maximum(lengths, 1e-9)

        pixels = _project(position_map.reshape(-1, 3), view).reshape(
            atlas_size, atlas_size, 2
        )
        map_x = np.ascontiguousarray(pixels[:, :, 0])
        map_y = np.ascontiguousarray(pixels[:, :, 1])

        color = cv2.remap(
            view.image_rgb,
            map_x,
            map_y,
            cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_CONSTANT,
            borderValue=(0, 0, 0),
        ).astype(np.float32) / 255.0

        height, width = view.image_rgb.shape[:2]
        in_bounds = (
            (map_x >= 0) & (map_x <= width - 1) & (map_y >= 0) & (map_y <= height - 1)
        )

        # Camera looks along -Z, so +Z faces the viewer.
        facing = np.clip(normal_map[:, :, 2], 0.0, 1.0)
        visible = _visibility(posed_unwrapped, topology.faces, view, position_map)

        weight = (
            # Gentler facing falloff keeps ears/temples from grazing out of the bake.
            facing**1.15
            * visible
            * in_bounds.astype(np.float32)
            * raster["coverage"].astype(np.float32)
            * float(np.clip(view.sharpness / max_sharpness, 0.2, 1.0))
        )

        # Side views own the ear/temple charts that the frontal hero never sees.
        abs_yaw = abs(float(view.yaw_deg))
        if abs_yaw >= 45.0:
            weight = np.clip(weight * (1.35 + 0.015 * min(abs_yaw, 90.0)), 0.0, 1.0)

        if index == fit.hero_index:
            # Prefer the frontal capture so the atlas matches the patient photo.
            weight = np.clip(weight * 2.85, 0.0, 1.0)
            hero_color = color.copy()
            hero_weight = weight.copy()
        elif hero_color is not None and hero_weight is not None:
            color = color * _color_gain(color, weight, hero_color, hero_weight)

        # Mild intrinsic-style equalization: lift local shadow without inventing hue.
        luma = (
            0.299 * color[:, :, 0]
            + 0.587 * color[:, :, 1]
            + 0.114 * color[:, :, 2]
        )
        luma_blur = cv2.GaussianBlur(luma, (0, 0), max(atlas_size / 48.0, 2.0))
        equalize = np.clip(
            (luma_blur + 0.08) / np.maximum(luma + 0.08, 1e-3), 0.82, 1.18
        )
        color = np.clip(color * equalize[:, :, None], 0.0, 1.0)

        low = cv2.GaussianBlur(color, (0, 0), blur_sigma)
        high = color - low

        weight_column = weight[:, :, None]
        accumulated_weight += weight_column
        accumulated_low += low * weight_column
        # A steeper weight for detail lets the best-placed view own the pores
        # while lighting still blends smoothly.
        sharp = weight_column**5
        sharp_weight += sharp
        accumulated_high += high * sharp

        per_view_coverage[index] = float((weight > 0.12).mean())

    if progress:
        progress(0.86, "texture", "Blending views and filling unseen areas")

    low_band = accumulated_low / np.maximum(accumulated_weight, 1e-6)
    high_band = accumulated_high / np.maximum(sharp_weight, 1e-12)
    # Stronger detail boost restores pore/hair edges the blur band softens.
    baked = np.clip(low_band + high_band * 1.32, 0.0, 1.0)

    chart = raster["coverage"]
    observed = (accumulated_weight[:, :, 0] > 0.1) & chart
    coverage = float(observed.sum() / max(chart.sum(), 1))

    baked_uint8 = (baked * 255.0).astype(np.uint8)
    missing = (chart & ~observed).astype(np.uint8)

    if missing.any():
        # Seed holes with the patient's observed mid-face skin tone before
        # inpaint — Telea alone often drifts toward pale/white on ears.
        observed_rgb = baked_uint8[observed]
        if len(observed_rgb) > 64:
            skin_mean = np.median(observed_rgb.astype(np.float32), axis=0)
            seeded = baked_uint8.copy()
            seeded[missing > 0] = skin_mean.astype(np.uint8)
        else:
            seeded = baked_uint8
        filled = cv2.inpaint(seeded, missing, 14, cv2.INPAINT_TELEA)
        if coverage < PRIOR_COVERAGE_THRESHOLD and prior_texture is not None:
            prior = _load_prior(prior_texture, atlas_size, baked_uint8, observed)
            if prior is not None:
                filled = np.where(missing[:, :, None] > 0, prior, filled)
        ramp = np.clip(accumulated_weight[:, :, 0] / 0.1, 0.0, 1.0)
        ramp = cv2.GaussianBlur(ramp, (0, 0), max(atlas_size / 280.0, 1.2))[:, :, None]
        baked_uint8 = (
            baked_uint8.astype(np.float32) * ramp + filled.astype(np.float32) * (1.0 - ramp)
        ).astype(np.uint8)

    roughness = _roughness_from_albedo(baked_uint8)
    ao = _ao_from_bake(
        baked_uint8,
        accumulated_weight[:, :, 0],
        high_band,
        chart.astype(np.float32),
    )

    return BakeResult(
        albedo=baked_uint8,
        roughness=roughness,
        ao=ao,
        position_map=position_map_canonical,
        coverage=coverage,
        per_view_coverage=per_view_coverage,
        atlas_size=atlas_size,
    )


def _load_prior(
    path: Path, atlas_size: int, baked: np.ndarray, observed: np.ndarray
) -> np.ndarray | None:
    """DECA's mean face texture, colour-matched to this patient."""
    if not path.is_file():
        return None
    prior = cv2.imread(str(path), cv2.IMREAD_COLOR)
    if prior is None:
        return None
    prior = cv2.cvtColor(prior, cv2.COLOR_BGR2RGB)
    prior = cv2.resize(prior, (atlas_size, atlas_size), interpolation=cv2.INTER_LINEAR)
    if observed.sum() > 256:
        target = baked[observed].mean(axis=0).astype(np.float32)
        source = prior[observed].mean(axis=0).astype(np.float32)
        gain = np.clip(target / np.maximum(source, 1e-3), 0.5, 2.0)
        prior = np.clip(prior.astype(np.float32) * gain, 0, 255).astype(np.uint8)
    return prior


def fallback_normal_from_albedo(albedo: np.ndarray) -> np.ndarray:
    """Weak tangent normals from albedo when DECA detail is unavailable."""
    gray = cv2.cvtColor(albedo, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
    soft = cv2.GaussianBlur(gray, (0, 0), 1.2)
    height = soft - gray
    gu = cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=3) / 8.0
    gv = cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=3) / 8.0
    normal = np.stack([-gu * 2.2, -gv * 2.2, np.ones_like(gu)], axis=2)
    normal /= np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1e-9)
    return np.clip((normal * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)


def _roughness_from_albedo(albedo: np.ndarray) -> np.ndarray:
    """
    Heuristic roughness map.

    Saturated red areas (lips, inner eyelids) are wetter and therefore glossier
    than the surrounding skin. Local contrast (pores) slightly lowers roughness
    so micro-relief catches light.
    """
    hsv = cv2.cvtColor(albedo, cv2.COLOR_RGB2HSV)
    saturation = hsv[:, :, 1].astype(np.float32) / 255.0
    gray = cv2.cvtColor(albedo, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
    local = cv2.GaussianBlur(gray, (0, 0), 1.5)
    contrast = np.clip(np.abs(gray - local) * 4.0, 0.0, 1.0)
    roughness = 0.68 - 0.26 * np.clip(saturation * 1.6, 0.0, 1.0) - 0.12 * contrast
    return (np.clip(roughness, 0.26, 0.92) * 255.0).astype(np.uint8)


def _ao_from_bake(
    albedo: np.ndarray,
    weight: np.ndarray,
    high_band: np.ndarray,
    chart: np.ndarray,
) -> np.ndarray:
    """
    Cavity / AO proxy from local darkening + multi-view consensus.

    Not a full ray-traced AO — enough for soft contact in creases and under
    the nose when used as MeshPhysicalMaterial.aoMap.
    """
    gray = cv2.cvtColor(albedo, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255.0
    soft = cv2.GaussianBlur(gray, (0, 0), max(albedo.shape[0] / 64.0, 2.0))
    cavity = np.clip(1.0 - (soft - gray) * 3.5, 0.35, 1.0)
    detail = np.linalg.norm(high_band, axis=2)
    if detail.max() > 1e-6:
        detail = detail / (np.percentile(detail[detail > 0], 95) + 1e-6)
    crease = np.clip(1.0 - detail * 0.35, 0.45, 1.0)
    consensus = np.clip(0.55 + 0.45 * np.clip(weight / 0.6, 0.0, 1.0), 0.55, 1.0)
    ao = cavity * crease * consensus
    ao = np.where(chart > 0.5, ao, 1.0)
    ao = cv2.GaussianBlur(ao.astype(np.float32), (0, 0), 0.8)
    return (np.clip(ao, 0.3, 1.0) * 255.0).astype(np.uint8)
