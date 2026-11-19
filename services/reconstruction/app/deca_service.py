"""
DECA reconstruction service.

Uses local weights under DECA_MODEL_PATH. Falls back to procedural when
DECA/torch/weights are unavailable.

Runs without pytorch3d / CUDA rasterizer: topology is loaded from OBJ and
decode() is called with rendering disabled.
"""

from __future__ import annotations

import inspect
import os
from types import SimpleNamespace
from typing import Any

import numpy as np
from PIL import Image

from app.face_crop import crop_face_square, image_to_chw_float

DECA_MODEL_PATH = os.environ.get("DECA_MODEL_PATH", "/models/DECA")
DECA_ENABLED = os.environ.get("DECA_ENABLED", "false").lower() == "true"

REQUIRED_WEIGHT_FILES = [
    "deca_model.tar",
    "FLAME_albedo_from_BFM.npz",
    "head_template.obj",
    "generic_model.pkl",
]

RUNTIME_DATA_FILES = [
    "landmark_embedding.npy",
    "fixed_displacement_256.npy",
    "texture_data_256.npy",
    "uv_face_mask.png",
    "uv_face_eye_mask.png",
    "mean_texture.jpg",
]

_deca_instance: Any = None


def _ensure_chumpy_compat() -> None:
    """Make chumpy 0.70 importable on Python 3.11+ / NumPy 2.x."""
    if not hasattr(inspect, "getargspec"):
        inspect.getargspec = inspect.getfullargspec  # type: ignore[attr-defined]

    bool_type = getattr(np, "bool_", bool)
    for name, value in (
        ("bool", bool_type),
        ("int", int),
        ("float", float),
        ("complex", complex),
        ("object", object),
        ("str", str),
        ("unicode", str),
    ):
        if not hasattr(np, name):
            setattr(np, name, value)


def _site_packages_data_dir() -> str:
    import site

    for root in site.getsitepackages():
        candidate = os.path.join(root, "data")
        if os.path.isdir(candidate):
            return candidate
    return os.path.join(os.path.dirname(os.__file__), "site-packages", "data")


def _sync_runtime_data() -> list[str]:
    """Ensure DECA runtime assets exist under site-packages/data."""
    missing: list[str] = []
    data_dir = _site_packages_data_dir()
    os.makedirs(data_dir, exist_ok=True)

    # Prefer weights from DECA_MODEL_PATH; fill gaps from DECA-master/data.
    search_roots = [
        DECA_MODEL_PATH,
        os.path.join("C:\\", "elviora-py", "DECA-master", "data"),
    ]

    needed = REQUIRED_WEIGHT_FILES + RUNTIME_DATA_FILES
    for name in needed:
        dest = os.path.join(data_dir, name)
        if os.path.isfile(dest) and os.path.getsize(dest) > 0:
            continue
        copied = False
        for root in search_roots:
            src = os.path.join(root, name)
            if os.path.isfile(src) and os.path.getsize(src) > 0:
                import shutil

                shutil.copy2(src, dest)
                copied = True
                break
        if not copied and not (os.path.isfile(dest) and os.path.getsize(dest) > 0):
            missing.append(name)
    return missing


def get_deca_status() -> dict[str, Any]:
    reasons: list[str] = []
    files_present: dict[str, bool] = {}

    if not DECA_ENABLED:
        reasons.append("DECA_ENABLED_false")

    torch_ok = False
    try:
        import torch  # noqa: F401

        torch_ok = True
    except Exception:
        reasons.append("torch_not_installed")

    _ensure_chumpy_compat()

    chumpy_ok = False
    try:
        import chumpy  # noqa: F401

        chumpy_ok = True
    except Exception:
        reasons.append("chumpy_not_installed")

    decalib_ok = False
    try:
        from decalib.deca import DECA  # noqa: F401

        decalib_ok = True
    except Exception:
        reasons.append("decalib_not_installed")

    dir_ok = os.path.isdir(DECA_MODEL_PATH)
    if not dir_ok:
        reasons.append("model_path_missing")

    for name in REQUIRED_WEIGHT_FILES:
        path = os.path.join(DECA_MODEL_PATH, name)
        present = os.path.isfile(path) and os.path.getsize(path) > 0
        files_present[name] = present
        if not present:
            reasons.append(f"missing_{name}")

    runtime_missing = _sync_runtime_data() if dir_ok else list(RUNTIME_DATA_FILES)
    for name in runtime_missing:
        reasons.append(f"missing_runtime_{name}")
        files_present[name] = False

    available = (
        DECA_ENABLED
        and torch_ok
        and chumpy_ok
        and decalib_ok
        and dir_ok
        and all(files_present.get(n, False) for n in REQUIRED_WEIGHT_FILES)
        and not runtime_missing
    )

    return {
        "decaAvailable": available,
        "decaEnabled": DECA_ENABLED,
        "modelPath": DECA_MODEL_PATH,
        "torchOk": torch_ok,
        "chumpyOk": chumpy_ok,
        "decalibOk": decalib_ok,
        "filesPresent": files_present,
        "reasons": reasons,
    }


def is_deca_available() -> bool:
    return bool(get_deca_status()["decaAvailable"])


def _install_cpu_renderer_setup() -> None:
    """Replace DECA._setup_renderer so init works without pytorch3d/CUDA."""
    import torch
    import torch.nn.functional as F
    from skimage.io import imread
    from decalib.deca import DECA
    from decalib.utils import util

    def _setup_renderer_cpu(self, model_cfg):
        verts, uvcoords, faces, uvfaces = util.load_obj(model_cfg.topology_path)
        faces_b = faces[None, ...].long()
        uvcoords_b = uvcoords[None, ...].float()

        # Per-vertex UVs: average UVs referenced by faces that use each vertex.
        n_verts = int(faces.max().item()) + 1
        uv_accum = torch.zeros(n_verts, 2, dtype=torch.float32)
        uv_count = torch.zeros(n_verts, 1, dtype=torch.float32)
        flat_f = faces.reshape(-1)
        flat_uv = uvcoords[uvfaces.reshape(-1)]
        uv_accum.index_add_(0, flat_f, flat_uv)
        uv_count.index_add_(0, flat_f, torch.ones_like(flat_f, dtype=torch.float32).unsqueeze(1))
        uv_count = torch.clamp(uv_count, min=1.0)
        per_vertex_uv = (uv_accum / uv_count)[None, ...]

        self.render = SimpleNamespace(
            faces=faces_b.to(self.device),
            raw_uvcoords=uvcoords_b.to(self.device),
            raw_uvs=per_vertex_uv.to(self.device),
        )

        mask = imread(model_cfg.face_eye_mask_path).astype(np.float32) / 255.0
        mask_t = torch.from_numpy(mask[:, :, 0])[None, None, :, :].contiguous()
        self.uv_face_eye_mask = F.interpolate(
            mask_t, [model_cfg.uv_size, model_cfg.uv_size]
        ).to(self.device)

        mask = imread(model_cfg.face_mask_path).astype(np.float32) / 255.0
        mask_t = torch.from_numpy(mask[:, :, 0])[None, None, :, :].contiguous()
        self.uv_face_mask = F.interpolate(
            mask_t, [model_cfg.uv_size, model_cfg.uv_size]
        ).to(self.device)

        fixed_dis = np.load(model_cfg.fixed_displacement_path)
        self.fixed_uv_dis = torch.tensor(fixed_dis).float().to(self.device)

        mean_texture = imread(model_cfg.mean_tex_path).astype(np.float32) / 255.0
        mean_texture = torch.from_numpy(mean_texture.transpose(2, 0, 1))[
            None, :, :, :
        ].contiguous()
        self.mean_texture = F.interpolate(
            mean_texture, [model_cfg.uv_size, model_cfg.uv_size]
        ).to(self.device)

        self.dense_template = np.load(
            model_cfg.dense_template_path, allow_pickle=True, encoding="latin1"
        ).item()

    DECA._setup_renderer = _setup_renderer_cpu


def _get_deca():
    global _deca_instance

    if _deca_instance is not None:
        return _deca_instance

    _ensure_chumpy_compat()
    _sync_runtime_data()

    import torch
    from decalib.deca import DECA
    from decalib.utils.config import cfg as deca_cfg

    _install_cpu_renderer_setup()

    data_dir = _site_packages_data_dir()

    deca_cfg.model.use_tex = True
    deca_cfg.model.tex_path = os.path.join(DECA_MODEL_PATH, "FLAME_albedo_from_BFM.npz")
    deca_cfg.pretrained_modelpath = os.path.join(DECA_MODEL_PATH, "deca_model.tar")
    deca_cfg.model.topology_path = os.path.join(DECA_MODEL_PATH, "head_template.obj")
    deca_cfg.model.flame_model_path = os.path.join(data_dir, "generic_model.pkl")
    deca_cfg.model.flame_lmk_embedding_path = os.path.join(
        data_dir, "landmark_embedding.npy"
    )
    deca_cfg.model.fixed_displacement_path = os.path.join(
        data_dir, "fixed_displacement_256.npy"
    )
    deca_cfg.model.dense_template_path = os.path.join(data_dir, "texture_data_256.npy")
    deca_cfg.model.face_mask_path = os.path.join(data_dir, "uv_face_mask.png")
    deca_cfg.model.face_eye_mask_path = os.path.join(data_dir, "uv_face_eye_mask.png")
    deca_cfg.model.mean_tex_path = os.path.join(data_dir, "mean_texture.jpg")

    device = "cuda" if torch.cuda.is_available() else "cpu"

    # DECA weights were saved on CUDA; force CPU map when needed.
    _orig_torch_load = torch.load

    def _torch_load_mapped(*args, **kwargs):
        if device == "cpu":
            kwargs.setdefault("map_location", torch.device("cpu"))
        # Older DECA checkpoints are not weights-only safe.
        kwargs.setdefault("weights_only", False)
        return _orig_torch_load(*args, **kwargs)

    torch.load = _torch_load_mapped  # type: ignore[assignment]
    try:
        _deca_instance = DECA(config=deca_cfg, device=device)
    finally:
        torch.load = _orig_torch_load  # type: ignore[assignment]
    return _deca_instance


def get_deca():
    """Shared DECA instance. Used as the FLAME model and image encoder by
    flame_fit and as the detail decoder by detail_normals."""
    return _get_deca()


def _tensor_image_to_pil(tensor) -> Image.Image:
    arr = tensor.detach().cpu()
    if arr.ndim == 4:
        arr = arr[0]
    if arr.ndim == 3 and arr.shape[0] in (1, 3, 4):
        arr = arr.permute(1, 2, 0)
    arr = arr.numpy()
    arr = np.clip(arr, 0, 1)
    if arr.shape[-1] == 1:
        arr = np.repeat(arr, 3, axis=-1)
    return Image.fromarray((arr * 255).astype(np.uint8))


def encode_image(image: Image.Image):
    """Run DECA's encoder on a single image, returning its code dictionary.

    Geometry now comes from the multi-view fit in ``flame_fit``; this stays as
    the initialiser for that fit and for the detail decoder.
    """
    import torch

    deca = _get_deca()
    cropped, crop_meta = crop_face_square(image)
    chw = image_to_chw_float(cropped)
    tensor = torch.from_numpy(chw).unsqueeze(0).float().to(deca.device)
    with torch.no_grad():
        return deca.encode(tensor), crop_meta
