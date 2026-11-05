import base64
import io
from typing import Any

import numpy as np


def encode_float32_array(data: list[float] | Any) -> str:
    arr = np.asarray(data, dtype=np.float32)
    return base64.b64encode(arr.tobytes()).decode("ascii")


def encode_uint32_array(data: list[int] | Any) -> str:
    arr = np.asarray(data, dtype=np.uint32)
    return base64.b64encode(arr.tobytes()).decode("ascii")


def _to_pil(image):
    from PIL import Image

    if isinstance(image, Image.Image):
        return image
    return Image.fromarray(image)


def encode_png_base64(image) -> str:
    buffer = io.BytesIO()
    _to_pil(image).save(buffer, format="PNG")
    return base64.b64encode(buffer.getvalue()).decode("ascii")


def encode_image_data_url(image, image_format: str = "JPEG", quality: int = 92) -> str:
    """
    Encode as a data URL so the payload carries its own MIME type.

    The albedo atlas and hero photograph are photographic and go out as JPEG;
    at 2048 square a PNG atlas would add megabytes to every job poll for no
    visible gain. Normal maps stay PNG because banding in a normal map shows up
    as visible faceting.
    """
    pil = _to_pil(image)
    buffer = io.BytesIO()
    if image_format.upper() == "JPEG":
        pil.convert("RGB").save(buffer, format="JPEG", quality=quality, subsampling=0)
        mime = "image/jpeg"
    else:
        pil.save(buffer, format="PNG")
        mime = "image/png"
    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    return f"data:{mime};base64,{encoded}"


def mesh_to_response(
    vertices,
    uvs,
    indices,
    texture_image,
    source: str = "procedural",
    normal_map_image=None,
) -> dict[str, Any]:
    response: dict[str, Any] = {
        "vertices": encode_float32_array(vertices),
        "uvs": encode_float32_array(uvs),
        "indices": encode_uint32_array(indices),
        "texture": encode_png_base64(texture_image),
        "vertexCount": len(vertices) // 3,
        "source": source,
    }

    if normal_map_image is not None:
        response["normalMap"] = encode_png_base64(normal_map_image)

    return response


def fitted_mesh_to_response(
    *,
    vertices: np.ndarray,
    uvs: np.ndarray,
    indices: np.ndarray,
    source_index: np.ndarray,
    albedo,
    normal_map=None,
    roughness_map=None,
    ao_map=None,
    wrinkle_map=None,
    hero_photo=None,
    hero_camera: dict[str, Any] | None = None,
    mm_per_unit: float | None = None,
    source: str = "flame_multiview",
    extras: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Wire format for a fitted head: geometry, UV-space maps, and the camera
    that ties the mesh back to the patient's photograph."""
    response: dict[str, Any] = {
        "vertices": encode_float32_array(vertices.reshape(-1)),
        "uvs": encode_float32_array(uvs.reshape(-1)),
        "indices": encode_uint32_array(indices.reshape(-1)),
        "sourceIndex": encode_uint32_array(source_index.reshape(-1)),
        "texture": encode_image_data_url(albedo, "JPEG", 98),
        "vertexCount": int(vertices.reshape(-1).shape[0] // 3),
        "source": source,
    }

    if normal_map is not None:
        response["normalMap"] = encode_image_data_url(normal_map, "PNG")
    if roughness_map is not None:
        response["roughnessMap"] = encode_image_data_url(roughness_map, "JPEG", 88)
    if ao_map is not None:
        response["aoMap"] = encode_image_data_url(ao_map, "JPEG", 88)
    if wrinkle_map is not None:
        response["wrinkleMap"] = encode_image_data_url(wrinkle_map, "JPEG", 88)
    if hero_photo is not None:
        response["heroPhoto"] = encode_image_data_url(hero_photo, "JPEG", 92)
    if hero_camera is not None:
        response["heroCamera"] = hero_camera
    if mm_per_unit is not None:
        response["mmPerUnit"] = float(mm_per_unit)
    if extras:
        response.update(extras)

    return response
