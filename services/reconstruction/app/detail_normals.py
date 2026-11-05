"""
Mesoscopic detail as a tangent-space normal map.

DECA's detail branch predicts a UV displacement map that adds pores, fine
creases and the sharp edges of the nasolabial fold. DECA's own conversion of
that map to normals goes through its rasterizer (``world2uv``), which needs
pytorch3d. We take the displacement straight from the decoder and differentiate
it in UV space instead, so the detail costs no extra geometry and no rasterizer.

The per-texel world scale comes from the position map, so the slope is in real
units rather than texels and the strength stays correct across the atlas where
UV density varies.
"""

from __future__ import annotations

from typing import Any

import cv2
import numpy as np


def _resize(array: np.ndarray, size: int) -> np.ndarray:
    if array.shape[0] == size and array.shape[1] == size:
        return array
    return cv2.resize(array, (size, size), interpolation=cv2.INTER_CUBIC)


def _micro_detail_height(
    atlas_size: int,
    face_mask: np.ndarray,
    seed: int = 17,
) -> np.ndarray:
    """
    Skin-only procedural pore field (no identity invention).

    Layered onto DECA displacement so cheeks/forehead keep micro-relief even
    when the detail decoder under-resolves pores at the atlas size.
    """
    rng = np.random.RandomState(seed)
    noise = rng.randn(atlas_size, atlas_size).astype(np.float32)
    fine = cv2.GaussianBlur(noise, (0, 0), max(atlas_size / 512.0, 0.4))
    mid = cv2.GaussianBlur(noise, (0, 0), max(atlas_size / 180.0, 1.2))
    height = fine * 0.55 + mid * 0.35
    # Soften lips / eye sockets slightly (lower V in DECA atlas tends facial).
    yy = np.linspace(0.0, 1.0, atlas_size, dtype=np.float32)[:, None]
    lip_fade = 1.0 - 0.45 * np.clip((yy - 0.42) / 0.22, 0.0, 1.0)
    height *= face_mask * lip_fade
    peak = float(np.percentile(np.abs(height[face_mask > 0.4]), 99)) if (
        face_mask > 0.4
    ).any() else 1.0
    return height / max(peak, 1e-6)


def build_detail_maps(
    codedict: dict[str, Any],
    position_map: np.ndarray,
    normalize_scale: float,
    *,
    strength: float = 1.35,
    micro_strength: float = 0.22,
) -> tuple[np.ndarray, np.ndarray]:
    """
    Returns (normal_map_rgb uint8, wrinkle_intensity uint8).

    ``position_map`` is the canonical-space position per texel, in the same
    normalized units as the exported mesh. ``normalize_scale`` converts DECA's
    displacement (FLAME units) into those units.
    """
    import torch

    from app.deca_service import get_deca

    deca = get_deca()
    atlas_size = position_map.shape[0]

    with torch.no_grad():
        detail_input = torch.cat(
            [codedict["pose"][:, 3:], codedict["exp"], codedict["detail"]], dim=1
        )
        uv_z = deca.D_detail(detail_input)
        masked = uv_z * deca.uv_face_eye_mask
        displacement = masked[0, 0] + deca.fixed_uv_dis
        face_mask = deca.uv_face_eye_mask[0, 0]

        displacement_np = displacement.detach().cpu().numpy().astype(np.float32)
        mask_np = face_mask.detach().cpu().numpy().astype(np.float32)

    height = _resize(displacement_np, atlas_size) / max(normalize_scale, 1e-9)
    mask = _resize(mask_np, atlas_size)
    micro = _micro_detail_height(atlas_size, mask)
    # Micro overlay in the same canonical units as DECA height (fractional).
    height = height + micro * micro_strength * float(np.std(height[mask > 0.4]) or 0.002)

    # World units spanned by one texel step, per texel.
    step_u = np.zeros((atlas_size, atlas_size), dtype=np.float32)
    step_v = np.zeros((atlas_size, atlas_size), dtype=np.float32)
    step_u[:, :-1] = np.linalg.norm(
        position_map[:, 1:, :] - position_map[:, :-1, :], axis=2
    )
    step_u[:, -1] = step_u[:, -2]
    step_v[:-1, :] = np.linalg.norm(
        position_map[1:, :, :] - position_map[:-1, :, :], axis=2
    )
    step_v[-1, :] = step_v[-2, :]

    # Charts are surrounded by padding where the step degenerates to zero.
    typical = float(np.median(step_u[step_u > 0])) if (step_u > 0).any() else 1.0
    step_u = np.maximum(step_u, typical * 0.1)
    step_v = np.maximum(step_v, typical * 0.1)

    gradient_u = cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=3) / 8.0
    gradient_v = cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=3) / 8.0

    slope_u = strength * gradient_u / step_u
    slope_v = strength * gradient_v / step_v

    # Heightfield normal in the (dP/du, dP/dv, N) basis, which is the basis
    # three.js reconstructs from UV derivatives.
    normal = np.stack([-slope_u, -slope_v, np.ones_like(slope_u)], axis=2)
    normal /= np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1e-9)

    # Outside the face region the displacement is meaningless, so fade to flat.
    fade = np.clip(mask * 1.2, 0.0, 1.0)[:, :, None]
    flat = np.zeros_like(normal)
    flat[:, :, 2] = 1.0
    normal = normal * fade + flat * (1.0 - fade)
    normal /= np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1e-9)

    normal_rgb = np.clip((normal * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)

    magnitude = np.hypot(slope_u, slope_v) * fade[:, :, 0]
    if magnitude.max() > 1e-6:
        magnitude = magnitude / np.percentile(magnitude[magnitude > 0], 98)
    wrinkle = np.clip(magnitude, 0.0, 1.0)
    wrinkle_map = (wrinkle * 255.0).astype(np.uint8)

    return normal_rgb, wrinkle_map
