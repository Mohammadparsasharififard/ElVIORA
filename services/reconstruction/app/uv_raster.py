"""
UV-space rasterization for the FLAME topology.

Two things live here:

1. ``unwrap_uv_mesh`` splits vertices that carry more than one UV coordinate.
   FLAME's OBJ indexes vertices and UVs separately, but a GPU vertex buffer
   allows exactly one UV per vertex. Averaging the UVs of a seam vertex (the
   previous behaviour) smears texture across the seam; duplicating the vertex
   is the correct fix.

2. ``load_uv_raster`` maps every texel of the atlas back to a triangle plus
   barycentric weights. The UV layout is fixed for a given topology, so this is
   computed once and cached to an ``.npz``; afterwards a patient's position map,
   normal map and texture bake are all just barycentric blends.

Row convention follows DECA's UV assets (mean_texture.jpg, uv_face_mask.png,
the detail displacement map): row 0 is v = 0. Exported UVs are the OBJ values
unchanged, and the viewer sets ``flipY = false``, so the two agree.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import numpy as np

ASSET_DIR = Path(__file__).resolve().parents[1] / "assets"
DEFAULT_ATLAS_SIZE = int(os.environ.get("ELVIORA_ATLAS_SIZE", "2048"))


def unwrap_uv_mesh(
    faces: np.ndarray, uvfaces: np.ndarray, uvcoords: np.ndarray
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Split UV seams into distinct vertices.

    Returns (new_faces, new_uvs, source_index) where ``source_index[i]`` is the
    original FLAME vertex index for new vertex ``i``. Region masks and any other
    data authored against FLAME indices are remapped through it.
    """
    pairs = np.stack([faces.reshape(-1), uvfaces.reshape(-1)], axis=1)
    unique, inverse = np.unique(pairs, axis=0, return_inverse=True)

    new_faces = np.reshape(inverse, faces.shape).astype(np.int32)
    source_index = unique[:, 0].astype(np.int32)
    new_uvs = uvcoords[unique[:, 1]].astype(np.float32)
    return new_faces, new_uvs, source_index


def _rasterize_uv(
    uvs: np.ndarray, faces: np.ndarray, size: int
) -> tuple[np.ndarray, np.ndarray]:
    """
    Scan-convert UV triangles into a face index map and barycentric map.

    Loops over faces rather than texels: each triangle covers a handful of
    texels, so per-face bounding boxes keep this at a couple of seconds for
    FLAME's ~10k triangles.
    """
    face_index = np.full((size, size), -1, dtype=np.int32)
    barycentric = np.zeros((size, size, 3), dtype=np.float32)

    # Texel centres sit at (i + 0.5) / size.
    columns = uvs[:, 0] * size - 0.5
    rows = uvs[:, 1] * size - 0.5

    for triangle in range(faces.shape[0]):
        i0, i1, i2 = faces[triangle]
        x0, x1, x2 = columns[i0], columns[i1], columns[i2]
        y0, y1, y2 = rows[i0], rows[i1], rows[i2]

        min_x = int(np.floor(min(x0, x1, x2)))
        max_x = int(np.ceil(max(x0, x1, x2)))
        min_y = int(np.floor(min(y0, y1, y2)))
        max_y = int(np.ceil(max(y0, y1, y2)))
        min_x = max(min_x, 0)
        min_y = max(min_y, 0)
        max_x = min(max_x, size - 1)
        max_y = min(max_y, size - 1)
        if max_x < min_x or max_y < min_y:
            continue

        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-12:
            continue

        grid_x, grid_y = np.meshgrid(
            np.arange(min_x, max_x + 1, dtype=np.float32),
            np.arange(min_y, max_y + 1, dtype=np.float32),
        )
        weight1 = ((grid_x - x0) * (y2 - y0) - (x2 - x0) * (grid_y - y0)) / area
        weight2 = ((x1 - x0) * (grid_y - y0) - (grid_x - x0) * (y1 - y0)) / area
        weight0 = 1.0 - weight1 - weight2

        # Small negative tolerance closes hairline cracks between triangles.
        inside = (weight0 >= -1e-4) & (weight1 >= -1e-4) & (weight2 >= -1e-4)
        if not inside.any():
            continue

        ys = grid_y[inside].astype(np.int32)
        xs = grid_x[inside].astype(np.int32)
        face_index[ys, xs] = triangle
        barycentric[ys, xs, 0] = weight0[inside]
        barycentric[ys, xs, 1] = weight1[inside]
        barycentric[ys, xs, 2] = weight2[inside]

    return face_index, barycentric


def _dilate(face_index: np.ndarray, barycentric: np.ndarray, rings: int) -> None:
    """
    Grow the charts outward by a few texels, in place.

    Bilinear sampling at a chart edge reaches into empty space and drags black
    into the silhouette. Padding with the nearest valid texel prevents that.
    """
    size = face_index.shape[0]
    for _ in range(rings):
        empty = face_index < 0
        if not empty.any():
            return
        filled = ~empty
        for shift_y, shift_x in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            source = np.roll(np.roll(filled, shift_y, axis=0), shift_x, axis=1)
            take = empty & source
            if not take.any():
                continue
            ys, xs = np.nonzero(take)
            src_y = np.clip(ys - shift_y, 0, size - 1)
            src_x = np.clip(xs - shift_x, 0, size - 1)
            face_index[ys, xs] = face_index[src_y, src_x]
            barycentric[ys, xs] = barycentric[src_y, src_x]
            empty = face_index < 0
            filled = ~empty


def build_uv_raster(
    uvs: np.ndarray, faces: np.ndarray, size: int, dilation: int = 4
) -> dict[str, np.ndarray]:
    face_index, barycentric = _rasterize_uv(uvs, faces, size)
    interior = face_index >= 0
    _dilate(face_index, barycentric, dilation)
    return {
        "faceIndex": face_index,
        "barycentric": barycentric,
        "interior": interior,
        "coverage": face_index >= 0,
    }


def load_uv_raster(
    uvs: np.ndarray,
    faces: np.ndarray,
    size: int = DEFAULT_ATLAS_SIZE,
    cache_dir: Path | None = None,
) -> dict[str, np.ndarray]:
    """Cached ``build_uv_raster``. The cache key is atlas size plus topology size."""
    cache_dir = cache_dir or ASSET_DIR
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_path = cache_dir / f"flame_uv_raster_{size}_{faces.shape[0]}.npz"

    if cache_path.is_file():
        try:
            with np.load(cache_path) as data:
                return {key: data[key] for key in data.files}
        except Exception:
            cache_path.unlink(missing_ok=True)

    raster = build_uv_raster(uvs, faces, size)
    np.savez_compressed(cache_path, **raster)
    return raster


def sample_attribute(raster: dict[str, np.ndarray], faces: np.ndarray, values: np.ndarray):
    """
    Blend a per-vertex attribute into the atlas using the cached barycentrics.

    ``values`` is (V, C); the result is (size, size, C) with zeros outside the
    charts.
    """
    face_index = raster["faceIndex"]
    barycentric = raster["barycentric"]
    valid = face_index >= 0

    size = face_index.shape[0]
    channels = values.shape[1]
    output = np.zeros((size, size, channels), dtype=np.float32)

    triangles = faces[face_index[valid]]
    weights = barycentric[valid]
    blended = (
        values[triangles[:, 0]] * weights[:, 0:1]
        + values[triangles[:, 1]] * weights[:, 1:2]
        + values[triangles[:, 2]] * weights[:, 2:3]
    )
    output[valid] = blended.astype(np.float32)
    return output


def vertex_normals(vertices: np.ndarray, faces: np.ndarray) -> np.ndarray:
    """Area-weighted vertex normals."""
    normals = np.zeros_like(vertices, dtype=np.float64)
    v0 = vertices[faces[:, 0]]
    v1 = vertices[faces[:, 1]]
    v2 = vertices[faces[:, 2]]
    face_normals = np.cross(v1 - v0, v2 - v0)
    for column in range(3):
        np.add.at(normals, faces[:, column], face_normals)
    lengths = np.linalg.norm(normals, axis=1, keepdims=True)
    return (normals / np.maximum(lengths, 1e-12)).astype(np.float32)


def rasterize_depth(
    points_2d: np.ndarray, depth: np.ndarray, faces: np.ndarray, size: int
) -> np.ndarray:
    """
    Depth buffer of the mesh as seen by one view, used for occlusion tests.

    ``points_2d`` is in [0, size) pixel coordinates and ``depth`` increases
    toward the camera, so the buffer keeps the maximum.
    """
    buffer = np.full((size, size), -np.inf, dtype=np.float32)

    x = points_2d[:, 0]
    y = points_2d[:, 1]

    for triangle in range(faces.shape[0]):
        i0, i1, i2 = faces[triangle]
        x0, x1, x2 = x[i0], x[i1], x[i2]
        y0, y1, y2 = y[i0], y[i1], y[i2]

        min_x = max(int(np.floor(min(x0, x1, x2))), 0)
        max_x = min(int(np.ceil(max(x0, x1, x2))), size - 1)
        min_y = max(int(np.floor(min(y0, y1, y2))), 0)
        max_y = min(int(np.ceil(max(y0, y1, y2))), size - 1)
        if max_x < min_x or max_y < min_y:
            continue

        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-12:
            continue

        grid_x, grid_y = np.meshgrid(
            np.arange(min_x, max_x + 1, dtype=np.float32),
            np.arange(min_y, max_y + 1, dtype=np.float32),
        )
        weight1 = ((grid_x - x0) * (y2 - y0) - (x2 - x0) * (grid_y - y0)) / area
        weight2 = ((x1 - x0) * (grid_y - y0) - (grid_x - x0) * (y1 - y0)) / area
        weight0 = 1.0 - weight1 - weight2
        inside = (weight0 >= 0) & (weight1 >= 0) & (weight2 >= 0)
        if not inside.any():
            continue

        z = (
            weight0 * depth[i0] + weight1 * depth[i1] + weight2 * depth[i2]
        )
        ys = grid_y[inside].astype(np.int32)
        xs = grid_x[inside].astype(np.int32)
        np.maximum.at(buffer, (ys, xs), z[inside].astype(np.float32))

    return buffer


def build_cache_for_topology(size: int = DEFAULT_ATLAS_SIZE) -> dict[str, Any]:
    """Entry point for pre-generating the cache offline."""
    from app.flame_fit import load_topology

    uvcoords, uvfaces, faces = load_topology()
    new_faces, new_uvs, source_index = unwrap_uv_mesh(faces, uvfaces, uvcoords)
    raster = load_uv_raster(new_uvs, new_faces, size)
    return {
        "atlasSize": size,
        "vertexCount": int(new_uvs.shape[0]),
        "faceCount": int(new_faces.shape[0]),
        "sourceVertexCount": int(source_index.max() + 1),
        "coverage": float(raster["coverage"].mean()),
    }


if __name__ == "__main__":  # pragma: no cover - manual asset generation
    import json
    import sys

    requested = int(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_ATLAS_SIZE
    print(json.dumps(build_cache_for_topology(requested), indent=2))
