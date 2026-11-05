"""
Face crop helpers for DECA input.
DECA expects a tightly cropped RGB face near 224x224.
"""

from __future__ import annotations

from typing import Tuple

import numpy as np
from PIL import Image


DECA_INPUT_SIZE = 224


def crop_face_square(
    image: Image.Image,
    pad: float = 0.35,
    size: int = DECA_INPUT_SIZE,
) -> Tuple[Image.Image, dict]:
    """
    Crop a square region around the face using a center-weighted heuristic,
    then resize to DECA input size.

    Prefer calling with an explicit bbox via crop_with_bbox when landmarks exist.
    """
    rgb = image.convert("RGB")
    width, height = rgb.size

    # Heuristic: face typically occupies upper-central region of portrait photos.
    cx = width * 0.5
    cy = height * 0.42
    side = min(width, height) * 0.72

    return crop_with_bbox(
        rgb,
        cx - side / 2,
        cy - side / 2,
        side,
        side,
        pad=pad,
        size=size,
    )


def crop_with_bbox(
    image: Image.Image,
    x: float,
    y: float,
    w: float,
    h: float,
    pad: float = 0.35,
    size: int = DECA_INPUT_SIZE,
) -> Tuple[Image.Image, dict]:
    rgb = image.convert("RGB")
    width, height = rgb.size

    cx = x + w / 2.0
    cy = y + h / 2.0
    side = max(w, h) * (1.0 + pad)

    left = int(max(0, cx - side / 2.0))
    top = int(max(0, cy - side / 2.0))
    right = int(min(width, cx + side / 2.0))
    bottom = int(min(height, cy + side / 2.0))

    # Keep square within image bounds
    box_w = right - left
    box_h = bottom - top
    side_px = max(box_w, box_h, 32)
    left = max(0, min(left, width - side_px))
    top = max(0, min(top, height - side_px))
    right = min(width, left + side_px)
    bottom = min(height, top + side_px)

    cropped = rgb.crop((left, top, right, bottom)).resize(
        (size, size), Image.Resampling.LANCZOS
    )

    meta = {
        "left": left,
        "top": top,
        "right": right,
        "bottom": bottom,
        "inputWidth": width,
        "inputHeight": height,
        "outputSize": size,
    }
    return cropped, meta


def image_to_chw_float(image: Image.Image) -> np.ndarray:
    arr = np.asarray(image.convert("RGB"), dtype=np.float32) / 255.0
    return np.transpose(arr, (2, 0, 1))
