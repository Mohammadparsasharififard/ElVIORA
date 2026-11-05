"""
Placeholder grid mesh representing a failed reconstruction.

This is a curved photo on a grid, not a head. It is no longer a fallback for a
missing model, because presenting it as a result made a configuration problem
look like a broken scan. The frontend builds its own equivalent when the service
is unreachable; this remains only for explicit error responses and tests.
"""

from __future__ import annotations

import numpy as np
from PIL import Image


GRID_COLS = 48
GRID_ROWS = 64


def _depth_at(u: float, v: float, landmarks: list[tuple[float, float, float]] | None) -> float:
    if not landmarks:
        dist = np.hypot(u - 0.5, v - 0.5)
        return max(0.0, 0.12 - dist * 0.25)

    min_dist = min(np.hypot(u - lx, v - ly) for lx, ly, _ in landmarks)
    return max(0.0, 0.15 - min_dist * 1.8)


def build_procedural_mesh(image: Image.Image, landmarks=None):
    width, height = image.size

    min_x = width * 0.2
    max_x = width * 0.8
    min_y = height * 0.1
    max_y = height * 0.95

    if landmarks:
        xs = [point[0] * width for point in landmarks]
        ys = [point[1] * height for point in landmarks]
        pad_x = (max(xs) - min(xs)) * 0.12
        pad_y = (max(ys) - min(ys)) * 0.08
        min_x = max(0.0, min(xs) - pad_x)
        max_x = min(float(width), max(xs) + pad_x)
        min_y = max(0.0, min(ys) - pad_y)
        max_y = min(float(height), max(ys) + pad_y)

    vertex_count = GRID_COLS * GRID_ROWS
    vertices = np.zeros(vertex_count * 3, dtype=np.float32)
    uvs = np.zeros(vertex_count * 2, dtype=np.float32)
    indices = np.zeros((GRID_COLS - 1) * (GRID_ROWS - 1) * 6, dtype=np.uint32)

    vertex_index = 0
    for row in range(GRID_ROWS):
        for col in range(GRID_COLS):
            u = col / (GRID_COLS - 1)
            v = row / (GRID_ROWS - 1)
            px = min_x + u * (max_x - min_x)
            py = min_y + v * (max_y - min_y)
            nu = px / width
            nv = py / height

            vertices[vertex_index * 3] = (nu - 0.5) * 2.0
            vertices[vertex_index * 3 + 1] = -(nv - 0.5) * 2.0
            vertices[vertex_index * 3 + 2] = _depth_at(nu, nv, landmarks)

            uvs[vertex_index * 2] = nu
            uvs[vertex_index * 2 + 1] = nv
            vertex_index += 1

    index_offset = 0
    for row in range(GRID_ROWS - 1):
        for col in range(GRID_COLS - 1):
            top_left = row * GRID_COLS + col
            top_right = top_left + 1
            bottom_left = top_left + GRID_COLS
            bottom_right = bottom_left + 1
            indices[index_offset : index_offset + 6] = [
                top_left,
                bottom_left,
                top_right,
                top_right,
                bottom_left,
                bottom_right,
            ]
            index_offset += 6

    texture = image.convert("RGB")
    return vertices, uvs, indices, texture


def reconstruct_procedural(front_image: Image.Image, side_images: list[Image.Image] | None = None):
    # Side images slightly deepen jaw/chin region in v1 heuristic.
    vertices, uvs, indices, texture = build_procedural_mesh(front_image)

    if side_images:
        for _ in side_images:
            for i in range(2, len(vertices), 3):
                if abs(vertices[i]) < 0.2:
                    vertices[i] += 0.02

    return vertices, uvs, indices, texture
