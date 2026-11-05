"""
HQ photogrammetry tool discovery and health.
Looks for COLMAP / OpenMVS under env paths and common install locations.
"""

from __future__ import annotations

import os
import shutil
from pathlib import Path
from typing import Any


DEFAULT_TOOLS_ROOT = Path(os.environ.get("ELVIORA_TOOLS_ROOT", r"C:\elviora-tools"))
REPO_TOOLS_ROOT = Path(__file__).resolve().parents[1] / "tools"


def _which(name: str) -> str | None:
    return shutil.which(name)


def _find_exe(names: list[str], search_roots: list[Path]) -> str | None:
    env_map = {
        "colmap": "COLMAP_BIN",
        "DensifyPointCloud": "OPENMVS_BIN",
        "ReconstructMesh": "OPENMVS_BIN",
        "TextureMesh": "OPENMVS_BIN",
        "InterfaceCOLMAP": "OPENMVS_BIN",
    }
    for name in names:
        env_key = env_map.get(name)
        if env_key:
            raw = os.environ.get(env_key, "").strip()
            if raw:
                candidate = Path(raw)
                if candidate.is_file():
                    # COLMAP_BIN may point at colmap.exe; OPENMVS_BIN at folder or any exe
                    if candidate.name.lower().startswith(name.lower()) or name == "colmap":
                        if name == "colmap" or candidate.stem.lower() == name.lower():
                            return str(candidate)
                if candidate.is_dir():
                    for n in names:
                        hit = candidate / f"{n}.exe"
                        if hit.is_file():
                            return str(hit)
                        hit = candidate / n
                        if hit.is_file():
                            return str(hit)

        found = _which(name) or _which(f"{name}.exe")
        if found:
            return found

    for root in search_roots:
        if not root.exists():
            continue
        for name in names:
            for match in root.rglob(f"{name}.exe"):
                return str(match)
            for match in root.rglob(name):
                if match.is_file():
                    return str(match)
    return None


def find_colmap() -> str | None:
    return _find_exe(
        ["colmap"],
        [DEFAULT_TOOLS_ROOT / "COLMAP", DEFAULT_TOOLS_ROOT, REPO_TOOLS_ROOT / "COLMAP", REPO_TOOLS_ROOT],
    )


def find_openmvs_bin_dir() -> str | None:
    densify = _find_exe(
        ["DensifyPointCloud"],
        [DEFAULT_TOOLS_ROOT / "OpenMVS", DEFAULT_TOOLS_ROOT, REPO_TOOLS_ROOT / "OpenMVS", REPO_TOOLS_ROOT],
    )
    if densify:
        return str(Path(densify).parent)
    env = os.environ.get("OPENMVS_BIN", "").strip()
    if env and Path(env).is_dir():
        return env
    return None


def find_openmvs_tool(tool: str) -> str | None:
    bin_dir = find_openmvs_bin_dir()
    if not bin_dir:
        return None
    exe = Path(bin_dir) / f"{tool}.exe"
    if exe.is_file():
        return str(exe)
    plain = Path(bin_dir) / tool
    if plain.is_file():
        return str(plain)
    return _find_exe(
        [tool],
        [Path(bin_dir), DEFAULT_TOOLS_ROOT, REPO_TOOLS_ROOT],
    )


def get_cuda_status() -> dict[str, Any]:
    cuda_ok = False
    device_name = None
    torch_version = None
    try:
        import torch

        torch_version = torch.__version__
        cuda_ok = bool(torch.cuda.is_available())
        if cuda_ok:
            device_name = torch.cuda.get_device_name(0)
    except Exception:
        pass
    return {
        "cudaAvailable": cuda_ok,
        "torchVersion": torch_version,
        "cudaDevice": device_name,
    }


def get_hq_status() -> dict[str, Any]:
    colmap = find_colmap()
    openmvs_dir = find_openmvs_bin_dir()
    densify = find_openmvs_tool("DensifyPointCloud")
    reconstruct = find_openmvs_tool("ReconstructMesh")
    texture = find_openmvs_tool("TextureMesh")
    interface = find_openmvs_tool("InterfaceCOLMAP")

    colmap_ok = bool(colmap)
    openmvs_ok = bool(densify and reconstruct and texture)

    cuda = get_cuda_status()
    reasons: list[str] = []
    if not cuda["cudaAvailable"]:
        reasons.append("cuda_unavailable")
    if not colmap_ok:
        reasons.append("colmap_not_found")
    if not openmvs_ok:
        reasons.append("openmvs_not_found")

    # Photogrammetry is off by default: COLMAP needs matchable texture, and skin
    # has almost none, so on faces it fails or returns arbitrary topology that
    # procedure regions cannot be attached to. Multi-view FLAME fitting replaced
    # it. Set ELVIORA_ENABLE_PHOTOGRAMMETRY=1 to use it for non-face subjects.
    enabled = os.environ.get("ELVIORA_ENABLE_PHOTOGRAMMETRY", "").lower() in (
        "1",
        "true",
        "yes",
    )
    if not enabled:
        reasons.append("photogrammetry_disabled")

    hq_available = enabled and colmap_ok and openmvs_ok

    return {
        **cuda,
        "photogrammetryEnabled": enabled,
        "colmapOk": colmap_ok,
        "colmapPath": colmap,
        "openmvsOk": openmvs_ok,
        "openmvsBin": openmvs_dir,
        "openmvsTools": {
            "DensifyPointCloud": densify,
            "ReconstructMesh": reconstruct,
            "TextureMesh": texture,
            "InterfaceCOLMAP": interface,
        },
        "hqPipelineAvailable": hq_available,
        "hqReasons": reasons,
        "toolsRoot": str(DEFAULT_TOOLS_ROOT),
    }
