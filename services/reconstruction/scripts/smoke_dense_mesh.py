"""Smoke-test dense HQ mesh budgets + 3D falloff used by filler/thread engines."""

from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.hq_pipeline import TARGET_VERTEX_COUNT, _decimate_mesh, _normalize_vertices


DENSE_THRESHOLD = 4000


def smooth_falloff(distance: float, radius: float) -> float:
    if radius <= 1e-8:
        return 0.0
    t = min(1.0, max(0.0, distance / radius))
    return (1.0 - t) ** 2


def vertex_region_falloff_3d(
    vertices: np.ndarray,
    vertex_index: int,
    center: np.ndarray,
    radius_uv: float,
) -> float:
    """Mirrors features/hybrid-engine/procedures/mesh-topology.ts dense path."""
    i = vertex_index * 3
    dx = vertices[i] - center[0]
    dy = vertices[i + 1] - center[1]
    dz = vertices[i + 2] - center[2]
    distance3d = math.hypot(dx, dy, dz)
    radius3d = radius_uv * 1.8
    return smooth_falloff(distance3d, radius3d)


def main() -> None:
    n = 180_000
    rng = np.random.default_rng(0)
    verts = rng.normal(0, 0.25, size=(n, 3)).astype(np.float32)
    faces = np.array(
        [[i, (i + 1) % n, (i + 2) % n] for i in range(0, n, 3)],
        dtype=np.int64,
    )

    decimated, faces_out = _decimate_mesh(verts, faces, TARGET_VERTEX_COUNT)
    decimated = _normalize_vertices(decimated)
    count = int(decimated.shape[0])

    assert count <= TARGET_VERTEX_COUNT + 5_000, f"too many verts: {count}"
    assert count >= DENSE_THRESHOLD, f"below dense threshold: {count}"
    assert faces_out.size >= 3, "no faces after decimation"

    flat = decimated.reshape(-1)
    center = decimated.mean(axis=0)
    weights = [
        vertex_region_falloff_3d(flat, i, center, radius_uv=0.12)
        for i in range(0, min(count, 500))
    ]
    assert max(weights) > 0.0, "falloff produced no influence near center"
    assert min(weights) < max(weights), "falloff is flat — deformation would be uniform"

    print(
        "procedure_smoke_ok",
        {
            "target": TARGET_VERTEX_COUNT,
            "decimatedVerts": count,
            "faces": int(faces_out.shape[0]),
            "isDense": count >= DENSE_THRESHOLD,
            "falloffMax": round(max(weights), 4),
            "falloffMin": round(min(weights), 4),
        },
    )


if __name__ == "__main__":
    main()
