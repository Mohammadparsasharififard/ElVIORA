"""
Anatomical region masks on the FLAME template.

Because the topology is fixed, vertex *i* is the same anatomical point on every
patient. That means regions can be resolved once against the neutral template
and reused, instead of being guessed at runtime from landmark distances on a
per-patient mesh (which changed behaviour with vertex count and had no notion of
which side of the surface it was on).

Each region is specified from anatomy: anchor points expressed as weighted
combinations of the 68 iBUG landmarks, a radius in millimetres, an injection
direction, and a clinical ceiling on projection. Those specs are the authored
artifact; the per-vertex weights below are derived from them.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np

# iBUG 68 left/right correspondence, used to generate the mirrored half of every
# paired region from a single spec.
_MIRROR68: list[int] = (
    [16 - i for i in range(17)]
    + [26, 25, 24, 23, 22, 21, 20, 19, 18, 17]
    + [27, 28, 29, 30]
    + [35, 34, 33, 32, 31]
    + [45, 44, 43, 42, 47, 46]
    + [39, 38, 37, 36, 41, 40]
    + [54, 53, 52, 51, 50, 49, 48, 59, 58, 57, 56, 55]
    + [64, 63, 62, 61, 60, 67, 66, 65]
)

Anchor = dict[int, float]


@dataclass
class RegionSpec:
    id: str
    label: str
    anchors: list[Anchor]
    radius_mm: float
    direction: tuple[float, float, float]
    max_projection_mm: float
    typical_ml: float
    # 0 uses the fixed direction only, 1 follows the surface normal. Bone-backed
    # sites (chin, jaw, temple) project along their own axis; soft sites bulge
    # along the surface.
    normal_blend: float = 0.65
    side: str = "center"
    mirrored: bool = False
    aliases: list[str] = field(default_factory=list)


def _mirror_anchor(anchor: Anchor) -> Anchor:
    return {_MIRROR68[index]: weight for index, weight in anchor.items()}


# Left = the subject's left, which is +x in FLAME's canonical frame.
_BASE_SPECS: list[RegionSpec] = [
    RegionSpec(
        id="lip-upper",
        label="Upper lip",
        anchors=[{50: 1.0}, {51: 1.0}, {52: 1.0}],
        radius_mm=11.0,
        direction=(0.0, 0.15, 1.0),
        max_projection_mm=4.0,
        typical_ml=0.5,
        normal_blend=0.75,
    ),
    RegionSpec(
        id="lip-lower",
        label="Lower lip",
        anchors=[{56: 1.0}, {57: 1.0}, {58: 1.0}],
        radius_mm=11.0,
        direction=(0.0, -0.15, 1.0),
        max_projection_mm=4.0,
        typical_ml=0.5,
        normal_blend=0.75,
    ),
    RegionSpec(
        id="lip",
        label="Lips",
        anchors=[{51: 1.0}, {57: 1.0}, {48: 1.0}, {54: 1.0}],
        radius_mm=12.0,
        direction=(0.0, 0.0, 1.0),
        max_projection_mm=4.0,
        typical_ml=0.8,
        normal_blend=0.8,
    ),
    RegionSpec(
        id="chin",
        label="Chin",
        anchors=[{8: 1.0}, {8: 0.6, 57: 0.4}],
        radius_mm=18.0,
        direction=(0.0, -0.35, 1.0),
        max_projection_mm=6.0,
        typical_ml=1.0,
        normal_blend=0.4,
    ),
    RegionSpec(
        id="nose",
        label="Nose",
        anchors=[{30: 1.0}, {29: 1.0}],
        radius_mm=11.0,
        direction=(0.0, 0.0, 1.0),
        max_projection_mm=3.0,
        typical_ml=0.4,
        normal_blend=0.5,
    ),
    RegionSpec(
        id="glabella",
        label="Glabella",
        anchors=[{21: 0.5, 22: 0.5}, {27: 1.0}],
        radius_mm=13.0,
        direction=(0.0, 0.0, 1.0),
        max_projection_mm=2.5,
        typical_ml=0.3,
        normal_blend=0.5,
    ),
    RegionSpec(
        id="forehead",
        label="Forehead",
        # Extrapolated upward from the brows, away from the nose bridge: there is
        # no iBUG landmark on the forehead itself. Weights sum to 1.
        anchors=[{19: 0.5, 24: 0.5, 21: 0.25, 22: 0.25, 27: -0.5}],
        radius_mm=32.0,
        direction=(0.0, 0.25, 1.0),
        max_projection_mm=3.0,
        typical_ml=1.5,
        normal_blend=0.7,
    ),
    RegionSpec(
        id="cheek",
        label="Cheeks",
        anchors=[{45: 0.55, 54: 0.45}, {36: 0.55, 48: 0.45}],
        radius_mm=23.0,
        direction=(0.0, 0.25, 1.0),
        max_projection_mm=5.0,
        typical_ml=1.2,
        normal_blend=0.6,
    ),
    RegionSpec(
        id="jaw",
        label="Jawline",
        anchors=[{11: 1.0}, {12: 1.0}, {13: 1.0}, {3: 1.0}, {4: 1.0}, {5: 1.0}],
        radius_mm=18.0,
        direction=(0.0, -0.1, 0.7),
        max_projection_mm=5.0,
        typical_ml=1.8,
        normal_blend=0.45,
    ),
    RegionSpec(
        id="temple",
        label="Temples",
        anchors=[{26: 0.6, 45: 0.4, 0: 0.0}, {17: 0.6, 36: 0.4}],
        radius_mm=20.0,
        direction=(0.0, 0.1, 0.6),
        max_projection_mm=5.0,
        typical_ml=0.6,
        normal_blend=0.8,
    ),
    RegionSpec(
        id="tear-trough",
        label="Tear troughs",
        anchors=[{41: 0.5, 40: 0.5}, {47: 0.5, 46: 0.5}],
        radius_mm=11.0,
        direction=(0.0, -0.1, 1.0),
        max_projection_mm=2.0,
        typical_ml=0.4,
        normal_blend=0.7,
    ),
    # Paired regions: the mirrored half is generated automatically.
    RegionSpec(
        id="malar-left",
        label="Left malar",
        anchors=[{45: 0.55, 54: 0.45}],
        radius_mm=21.0,
        direction=(0.35, 0.25, 1.0),
        max_projection_mm=5.0,
        typical_ml=0.6,
        side="left",
        mirrored=True,
    ),
    RegionSpec(
        id="submalar-left",
        label="Left submalar",
        anchors=[{54: 0.5, 12: 0.5}],
        radius_mm=20.0,
        direction=(0.3, 0.0, 1.0),
        max_projection_mm=4.0,
        typical_ml=0.5,
        side="left",
        mirrored=True,
    ),
    RegionSpec(
        id="nasolabial-left",
        label="Left nasolabial fold",
        anchors=[{35: 0.5, 54: 0.5}, {35: 0.7, 54: 0.3}],
        radius_mm=12.0,
        direction=(0.2, 0.1, 1.0),
        max_projection_mm=3.0,
        typical_ml=0.4,
        normal_blend=0.8,
        side="left",
        mirrored=True,
    ),
    RegionSpec(
        id="pre-jowl-left",
        label="Left pre-jowl",
        anchors=[{10: 0.5, 11: 0.5}],
        radius_mm=15.0,
        direction=(0.25, -0.2, 0.8),
        max_projection_mm=4.0,
        typical_ml=0.4,
        normal_blend=0.5,
        side="left",
        mirrored=True,
    ),
    RegionSpec(
        id="jawline-left",
        label="Left jawline",
        anchors=[{11: 1.0}, {12: 1.0}, {13: 1.0}],
        radius_mm=17.0,
        direction=(0.3, -0.1, 0.7),
        max_projection_mm=5.0,
        typical_ml=0.9,
        normal_blend=0.45,
        side="left",
        mirrored=True,
    ),
    RegionSpec(
        id="temple-left",
        label="Left temple",
        anchors=[{26: 0.6, 45: 0.4}],
        radius_mm=19.0,
        direction=(0.55, 0.1, 0.6),
        max_projection_mm=5.0,
        typical_ml=0.6,
        normal_blend=0.8,
        side="left",
        mirrored=True,
    ),
    RegionSpec(
        id="brow-left",
        label="Left brow",
        anchors=[{23: 1.0}, {24: 1.0}, {25: 1.0}],
        radius_mm=14.0,
        direction=(0.1, 0.45, 1.0),
        max_projection_mm=2.5,
        typical_ml=0.2,
        normal_blend=0.7,
        side="left",
        mirrored=True,
    ),
    RegionSpec(
        id="crows-feet-left",
        label="Left crow's feet",
        anchors=[{45: 1.0}],
        radius_mm=13.0,
        direction=(0.5, 0.1, 0.9),
        max_projection_mm=1.5,
        typical_ml=0.1,
        normal_blend=0.85,
        side="left",
        mirrored=True,
    ),
]


def _expand_specs() -> list[RegionSpec]:
    specs: list[RegionSpec] = []
    for spec in _BASE_SPECS:
        specs.append(spec)
        if not spec.mirrored:
            continue
        specs.append(
            RegionSpec(
                id=spec.id.replace("-left", "-right"),
                label=spec.label.replace("Left", "Right"),
                anchors=[_mirror_anchor(anchor) for anchor in spec.anchors],
                radius_mm=spec.radius_mm,
                direction=(-spec.direction[0], spec.direction[1], spec.direction[2]),
                max_projection_mm=spec.max_projection_mm,
                typical_ml=spec.typical_ml,
                normal_blend=spec.normal_blend,
                side="right",
                mirrored=True,
            )
        )
    return specs


REGION_SPECS = _expand_specs()


def _anchor_position(landmarks: np.ndarray, anchor: Anchor) -> np.ndarray:
    total = sum(anchor.values())
    position = np.zeros(3, dtype=np.float64)
    for index, weight in anchor.items():
        position += landmarks[index] * weight
    if abs(total - 1.0) > 1e-6 and abs(total) > 1e-6:
        position /= total
    return position


def _resolve_region(
    spec: RegionSpec,
    vertices: np.ndarray,
    normals: np.ndarray,
    landmarks: np.ndarray,
    units_per_mm: float,
) -> dict[str, Any] | None:
    radius = spec.radius_mm * units_per_mm
    direction = np.asarray(spec.direction, dtype=np.float64)
    direction /= max(np.linalg.norm(direction), 1e-9)

    weights = np.zeros(vertices.shape[0], dtype=np.float64)

    for anchor in spec.anchors:
        center = _anchor_position(landmarks, anchor)
        offset = vertices - center
        distance = np.linalg.norm(offset, axis=1)
        near = distance < radius
        if not near.any():
            continue
        t = 1.0 - distance[near] / radius
        falloff = t * t * (3.0 - 2.0 * t)

        # Reject the far side of the surface. Without this, a chin mask reaches
        # through to the underside of the jaw and inside of the mouth, and lips
        # bleed onto the teeth line.
        facing = normals[near] @ direction
        falloff = falloff * np.clip((facing + 0.15) / 0.85, 0.0, 1.0)

        weights[near] = np.maximum(weights[near], falloff)

    active = np.nonzero(weights > 1e-3)[0]
    if active.size == 0:
        return None

    return {
        "id": spec.id,
        "label": spec.label,
        "side": spec.side,
        "radiusMm": spec.radius_mm,
        "maxProjectionMm": spec.max_projection_mm,
        "typicalMl": spec.typical_ml,
        "normalBlend": spec.normal_blend,
        "direction": [float(v) for v in direction],
        "indices": active.astype(np.uint32),
        "weights": weights[active].astype(np.float32),
    }


def _mirror_index(vertices: np.ndarray) -> np.ndarray:
    """
    For each vertex, the index of its mirror across the midline.

    FLAME is modelled symmetrically, so a nearest-neighbour match against the
    x-flipped template recovers the pairing exactly; it is what lets a filler
    placed on one cheek be applied identically to the other.
    """
    from scipy.spatial import cKDTree  # type: ignore

    flipped = vertices.copy()
    flipped[:, 0] *= -1.0
    _distance, index = cKDTree(vertices).query(flipped)
    return index.astype(np.uint32)


def _mirror_index_numpy(vertices: np.ndarray) -> np.ndarray:
    """cKDTree-free fallback; 5k vertices makes the brute-force pass cheap."""
    flipped = vertices.copy()
    flipped[:, 0] *= -1.0
    result = np.empty(vertices.shape[0], dtype=np.uint32)
    block = 512
    for start in range(0, vertices.shape[0], block):
        chunk = flipped[start : start + block]
        distances = np.linalg.norm(chunk[:, None, :] - vertices[None, :, :], axis=2)
        result[start : start + block] = np.argmin(distances, axis=1)
    return result


_CACHE: dict[str, Any] | None = None


def get_region_masks() -> dict[str, Any]:
    """Resolved masks for the FLAME template. Computed once per process."""
    global _CACHE
    if _CACHE is not None:
        return _CACHE

    import torch

    from app.deca_service import get_deca
    from app.flame_fit import REFERENCE_IPD_MM, load_topology
    from app.uv_raster import vertex_normals

    deca = get_deca()
    with torch.no_grad():
        # All-zero codes give FLAME's neutral mean face: the same topology every
        # patient shares, and therefore the right place to resolve regions.
        zeros_shape = torch.zeros(1, 100, device=deca.device)
        zeros_exp = torch.zeros(1, 50, device=deca.device)
        zeros_pose = torch.zeros(1, 6, device=deca.device)
        template, _lmk2d, landmarks3d = deca.flame(
            shape_params=zeros_shape,
            expression_params=zeros_exp,
            pose_params=zeros_pose,
        )

    vertices = template[0].detach().cpu().numpy().astype(np.float64)
    landmarks = landmarks3d[0].detach().cpu().numpy().astype(np.float64)

    center = vertices.mean(axis=0)
    scale = float(np.max(np.linalg.norm(vertices - center, axis=1))) or 1.0
    vertices = (vertices - center) / scale
    landmarks = (landmarks - center) / scale

    _uvcoords, _uvfaces, faces = load_topology()
    normals = vertex_normals(vertices, faces).astype(np.float64)

    right_eye = landmarks[36:42].mean(axis=0)
    left_eye = landmarks[42:48].mean(axis=0)
    ipd_units = float(np.linalg.norm(left_eye - right_eye))
    units_per_mm = ipd_units / REFERENCE_IPD_MM

    regions = []
    for spec in REGION_SPECS:
        resolved = _resolve_region(spec, vertices, normals, landmarks, units_per_mm)
        if resolved is not None:
            regions.append(resolved)

    try:
        mirror = _mirror_index(vertices)
    except Exception:
        mirror = _mirror_index_numpy(vertices)

    # Triangle areas in mm^2, so a filler amplitude can be solved for a real
    # volume in millilitres.
    v0 = vertices[faces[:, 0]]
    v1 = vertices[faces[:, 1]]
    v2 = vertices[faces[:, 2]]
    areas = 0.5 * np.linalg.norm(np.cross(v1 - v0, v2 - v0), axis=1)
    mm_per_unit = 1.0 / max(units_per_mm, 1e-9)
    areas_mm2 = areas * mm_per_unit * mm_per_unit

    _CACHE = {
        "regions": regions,
        "mirrorIndex": mirror,
        "faceAreasMm2": areas_mm2.astype(np.float32),
        "faces": faces,
        "vertexCount": int(vertices.shape[0]),
        "mmPerUnit": mm_per_unit,
    }
    return _CACHE


def region_masks_response() -> dict[str, Any]:
    """Wire format. Weights and indices are binary because the masks together
    cover most of the head several times over."""
    from app.mesh_export import encode_float32_array, encode_uint32_array

    masks = get_region_masks()
    return {
        "vertexCount": masks["vertexCount"],
        "mmPerUnit": masks["mmPerUnit"],
        "mirrorIndex": encode_uint32_array(masks["mirrorIndex"]),
        "faceAreasMm2": encode_float32_array(masks["faceAreasMm2"]),
        "regions": [
            {
                "id": region["id"],
                "label": region["label"],
                "side": region["side"],
                "radiusMm": region["radiusMm"],
                "maxProjectionMm": region["maxProjectionMm"],
                "typicalMl": region["typicalMl"],
                "normalBlend": region["normalBlend"],
                "direction": region["direction"],
                "indices": encode_uint32_array(region["indices"]),
                "weights": encode_float32_array(region["weights"]),
            }
            for region in masks["regions"]
        ],
    }
