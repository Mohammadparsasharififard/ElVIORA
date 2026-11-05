"""
HQ photogrammetry pipeline: COLMAP SfM → OpenMVS dense + texture → FaceMeshData.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any, Callable

import numpy as np
from PIL import Image

from app.frame_extract import extract_keyframes, pick_frontal_frame
from app.hq_status import find_colmap, find_openmvs_tool, get_hq_status
from app.mesh_export import mesh_to_response

ProgressCb = Callable[[float, str, str], None]

# WebGL / deformation budget
TARGET_VERTEX_COUNT = int(os.environ.get("HQ_TARGET_VERTS", "60000"))


def _run(cmd: list[str], cwd: Path | None = None, env: dict | None = None) -> None:
    merged = os.environ.copy()
    if env:
        merged.update(env)
    # Ensure OpenMVS / COLMAP DLLs resolve
    if cwd:
        merged["PATH"] = str(cwd) + os.pathsep + merged.get("PATH", "")
    result = subprocess.run(
        cmd,
        cwd=str(cwd) if cwd else None,
        env=merged,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"Command failed ({result.returncode}): {' '.join(cmd)}\n"
            f"stdout:\n{result.stdout[-4000:]}\nstderr:\n{result.stderr[-4000:]}"
        )


def _decimate_mesh(
    vertices: np.ndarray,
    faces: np.ndarray,
    target_verts: int = TARGET_VERTEX_COUNT,
) -> tuple[np.ndarray, np.ndarray]:
    """Decimate with Open3D when available; otherwise stride-subsample faces."""
    n_verts = vertices.shape[0]
    if n_verts <= target_verts:
        return vertices, faces

    try:
        import open3d as o3d

        mesh = o3d.geometry.TriangleMesh()
        mesh.vertices = o3d.utility.Vector3dVector(vertices.astype(np.float64))
        mesh.triangles = o3d.utility.Vector3iVector(faces.astype(np.int32))
        mesh.remove_duplicated_vertices()
        mesh.remove_degenerate_triangles()
        mesh.remove_unreferenced_vertices()
        ratio = target_verts / max(len(mesh.vertices), 1)
        mesh = mesh.simplify_quadric_decimation(target_number_of_triangles=max(1000, int(len(mesh.triangles) * ratio)))
        mesh.remove_unreferenced_vertices()
        v = np.asarray(mesh.vertices, dtype=np.float32)
        f = np.asarray(mesh.triangles, dtype=np.int64)
        return v, f
    except Exception:
        # Face stride fallback
        step = max(1, n_verts // target_verts)
        keep = np.arange(0, n_verts, step)
        remap = -np.ones(n_verts, dtype=np.int64)
        remap[keep] = np.arange(len(keep))
        mask = (remap[faces[:, 0]] >= 0) & (remap[faces[:, 1]] >= 0) & (remap[faces[:, 2]] >= 0)
        new_faces = remap[faces[mask]]
        return vertices[keep].astype(np.float32), new_faces.astype(np.int64)


def _normalize_vertices(vertices: np.ndarray) -> np.ndarray:
    verts = vertices.astype(np.float32).copy()
    center = verts.mean(axis=0)
    verts -= center
    scale = float(np.max(np.linalg.norm(verts, axis=1)))
    if scale > 1e-8:
        verts /= scale
    return verts


def _spherical_uvs(vertices: np.ndarray) -> np.ndarray:
    x, y, z = vertices[:, 0], vertices[:, 1], vertices[:, 2]
    u = 0.5 + np.arctan2(x, z) / (2 * np.pi)
    v = 0.5 - np.arcsin(np.clip(y, -1.0, 1.0)) / np.pi
    return np.stack([u, v], axis=1).astype(np.float32)


def _load_obj_with_texture(
    obj_path: Path,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, Image.Image | None]:
    """Minimal OBJ loader (v / vt / f). Returns verts, uvs-per-vert, faces, texture image."""
    verts: list[list[float]] = []
    uvs: list[list[float]] = []
    faces_v: list[list[int]] = []
    faces_vt: list[list[int]] = []
    mtl_name = None
    obj_dir = obj_path.parent

    with open(obj_path, "r", encoding="utf-8", errors="replace") as f:
        for line in f:
            if line.startswith("v "):
                parts = line.split()
                verts.append([float(parts[1]), float(parts[2]), float(parts[3])])
            elif line.startswith("vt "):
                parts = line.split()
                uvs.append([float(parts[1]), float(parts[2])])
            elif line.startswith("mtllib "):
                mtl_name = line.split(None, 1)[1].strip()
            elif line.startswith("f "):
                corners = line.split()[1:]
                vi: list[int] = []
                ti: list[int] = []
                for c in corners:
                    bits = c.split("/")
                    vi.append(int(bits[0]) - 1)
                    if len(bits) > 1 and bits[1]:
                        ti.append(int(bits[1]) - 1)
                    else:
                        ti.append(-1)
                # triangulate fan
                for i in range(1, len(vi) - 1):
                    faces_v.append([vi[0], vi[i], vi[i + 1]])
                    faces_vt.append([ti[0], ti[i], ti[i + 1]])

    vertices = np.asarray(verts, dtype=np.float32)
    faces = np.asarray(faces_v, dtype=np.int64)
    uv_arr = np.asarray(uvs, dtype=np.float32) if uvs else np.zeros((0, 2), dtype=np.float32)

    # Average UV per vertex
    per_uv = np.zeros((len(vertices), 2), dtype=np.float32)
    counts = np.zeros((len(vertices), 1), dtype=np.float32)
    if len(uv_arr) and len(faces_vt):
        for fv, ft in zip(faces_v, faces_vt):
            for v_i, t_i in zip(fv, ft):
                if t_i >= 0:
                    per_uv[v_i] += uv_arr[t_i]
                    counts[v_i] += 1
        counts = np.clip(counts, 1, None)
        per_uv = per_uv / counts
    else:
        per_uv = _spherical_uvs(_normalize_vertices(vertices))

    texture = None
    if mtl_name:
        mtl_path = obj_dir / mtl_name
        if mtl_path.is_file():
            with open(mtl_path, "r", encoding="utf-8", errors="replace") as mf:
                for line in mf:
                    if line.lower().startswith("map_kd"):
                        tex_rel = line.split(None, 1)[1].strip().strip('"')
                        tex_path = obj_dir / tex_rel
                        if tex_path.is_file():
                            texture = Image.open(tex_path).convert("RGB")
                        break

    return vertices, per_uv, faces, texture


def _load_ply_mesh(ply_path: Path) -> tuple[np.ndarray, np.ndarray]:
    try:
        import open3d as o3d

        mesh = o3d.io.read_triangle_mesh(str(ply_path))
        if mesh.is_empty():
            raise RuntimeError("empty ply")
        v = np.asarray(mesh.vertices, dtype=np.float32)
        f = np.asarray(mesh.triangles, dtype=np.int64)
        return v, f
    except Exception as exc:
        raise RuntimeError(f"Failed to load PLY mesh {ply_path}: {exc}") from exc


def run_colmap_openmvs(
    images_dir: Path,
    work_dir: Path,
    progress: ProgressCb | None = None,
) -> Path:
    """Run COLMAP + OpenMVS. Returns path to textured OBJ (preferred) or PLY."""

    def report(p: float, stage: str, msg: str) -> None:
        if progress:
            progress(p, stage, msg)

    colmap = find_colmap()
    if not colmap:
        raise RuntimeError("COLMAP not found. Run scripts\\install-hq-tools.cmd")

    densify = find_openmvs_tool("DensifyPointCloud")
    reconstruct = find_openmvs_tool("ReconstructMesh")
    texture_tool = find_openmvs_tool("TextureMesh")
    interface = find_openmvs_tool("InterfaceCOLMAP")
    if not (densify and reconstruct and texture_tool and interface):
        raise RuntimeError("OpenMVS tools incomplete. Run scripts\\install-hq-tools.cmd")

    sparse = work_dir / "sparse"
    database = work_dir / "database.db"
    dense = work_dir / "dense"
    mvs_dir = work_dir / "mvs"
    for d in (sparse, dense, mvs_dir):
        d.mkdir(parents=True, exist_ok=True)

    report(0.1, "features", "COLMAP feature extraction")
    _run(
        [
            colmap,
            "feature_extractor",
            "--database_path",
            str(database),
            "--image_path",
            str(images_dir),
            "--ImageReader.single_camera",
            "1",
            "--SiftExtraction.use_gpu",
            "1" if get_hq_status().get("cudaAvailable") else "0",
        ]
    )

    report(0.25, "matching", "COLMAP matching")
    _run(
        [
            colmap,
            "exhaustive_matcher",
            "--database_path",
            str(database),
            "--SiftMatching.use_gpu",
            "1" if get_hq_status().get("cudaAvailable") else "0",
        ]
    )

    report(0.4, "mapping", "COLMAP SfM mapping")
    _run(
        [
            colmap,
            "mapper",
            "--database_path",
            str(database),
            "--image_path",
            str(images_dir),
            "--output_path",
            str(sparse),
        ]
    )

    # Use first reconstruction model
    model_dirs = sorted([p for p in sparse.iterdir() if p.is_dir()])
    if not model_dirs:
        raise RuntimeError("COLMAP produced no reconstruction. Capture a slower, longer orbit.")
    model_dir = model_dirs[0]

    report(0.5, "undistort", "COLMAP image undistortion")
    _run(
        [
            colmap,
            "image_undistorter",
            "--image_path",
            str(images_dir),
            "--input_path",
            str(model_dir),
            "--output_path",
            str(dense),
            "--output_type",
            "COLMAP",
        ]
    )

    report(0.55, "interface", "Convert COLMAP → OpenMVS")
    scene_mvs = mvs_dir / "scene.mvs"
    _run(
        [
            interface,
            "-i",
            str(dense),
            "-o",
            str(scene_mvs),
        ],
        cwd=Path(interface).parent,
    )

    report(0.65, "densify", "OpenMVS densify point cloud")
    dense_mvs = mvs_dir / "scene_dense.mvs"
    densify_cmd = [densify, "-i", str(scene_mvs), "-o", str(dense_mvs)]
    if os.environ.get("OPENMVS_USE_CUDA", "").lower() in ("1", "true", "yes"):
        densify_cmd += ["--cuda-device-index", "0"]
    densify_ok = False
    densify_error: Exception | None = None
    try:
        _run(densify_cmd, cwd=Path(densify).parent)
        densify_ok = True
    except RuntimeError as first_err:
        densify_error = first_err
        densify_cmd = [densify, "-i", str(scene_mvs), "-o", str(dense_mvs)]
        try:
            _run(densify_cmd, cwd=Path(densify).parent)
            densify_ok = True
        except RuntimeError as second_err:
            densify_error = second_err

    if densify_ok:
        report(0.8, "mesh", "OpenMVS reconstruct mesh")
        mesh_mvs = mvs_dir / "scene_dense_mesh.mvs"
        _run(
            [reconstruct, "-i", str(dense_mvs), "-o", str(mesh_mvs)],
            cwd=Path(reconstruct).parent,
        )

        report(0.9, "texture", "OpenMVS texture mesh")
        textured = mvs_dir / "scene_dense_mesh_texture.mvs"
        _run(
            [
                texture_tool,
                "-i",
                str(mesh_mvs),
                "-o",
                str(textured),
                "--export-type",
                "obj",
            ],
            cwd=Path(texture_tool).parent,
        )

        candidates = list(mvs_dir.glob("*.obj"))
        if not candidates:
            candidates = list(work_dir.rglob("*.obj"))
        if candidates:
            candidates.sort(key=lambda p: p.stat().st_mtime, reverse=True)
            return candidates[0]

        ply_candidates = list(mvs_dir.glob("*.ply"))
        if ply_candidates:
            ply_candidates.sort(key=lambda p: p.stat().st_mtime, reverse=True)
            return ply_candidates[0]

    # Fallback: COLMAP dense stereo + poisson mesh (no OpenMVS densify)
    report(0.7, "colmap_dense", "OpenMVS densify failed — trying COLMAP dense mesh")
    try:
        return _run_colmap_dense(colmap, dense, work_dir, progress=progress)
    except Exception as colmap_err:
        detail = str(densify_error) if densify_error else "unknown densify error"
        raise RuntimeError(
            f"OpenMVS densify failed ({detail}); COLMAP dense also failed ({colmap_err})"
        ) from colmap_err


def _run_colmap_dense(
    colmap: str,
    dense_dir: Path,
    work_dir: Path,
    progress: ProgressCb | None = None,
) -> Path:
    """COLMAP patch-match → fusion → poisson mesher."""

    def report(p: float, stage: str, msg: str) -> None:
        if progress:
            progress(p, stage, msg)

    report(0.72, "patch_match", "COLMAP patch_match_stereo")
    _run(
        [
            colmap,
            "patch_match_stereo",
            "--workspace_path",
            str(dense_dir),
            "--workspace_format",
            "COLMAP",
            "--PatchMatchStereo.geom_consistency",
            "true",
        ]
    )

    report(0.82, "fusion", "COLMAP stereo_fusion")
    fused = work_dir / "fused.ply"
    _run(
        [
            colmap,
            "stereo_fusion",
            "--workspace_path",
            str(dense_dir),
            "--workspace_format",
            "COLMAP",
            "--input_type",
            "geometric",
            "--output_path",
            str(fused),
        ]
    )

    report(0.9, "poisson", "COLMAP poisson_mesher")
    meshed = work_dir / "meshed.ply"
    _run(
        [
            colmap,
            "poisson_mesher",
            "--input_path",
            str(fused),
            "--output_path",
            str(meshed),
        ]
    )
    if not meshed.is_file():
        raise RuntimeError("COLMAP poisson_mesher produced no mesh")
    return meshed


def mesh_file_to_response(
    mesh_path: Path,
    fallback_texture: Image.Image | None = None,
    source: str = "photogrammetry",
) -> dict[str, Any]:
    """
    Export a photogrammetry mesh with the UV atlas OpenMVS produced.

    Decimation is skipped when the mesh carries UVs: quadric simplification
    creates new vertices, and there is no way to carry an atlas UV through that,
    so the choice is between a heavier mesh and a broken texture.
    """
    texture: Image.Image | None = None
    uvs: np.ndarray | None = None

    if mesh_path.suffix.lower() == ".obj":
        vertices, uvs, faces, texture = _load_obj_with_texture(mesh_path)
    else:
        vertices, faces = _load_ply_mesh(mesh_path)

    if uvs is None or uvs.shape[0] != vertices.shape[0]:
        vertices, faces = _decimate_mesh(vertices, faces, TARGET_VERTEX_COUNT)
        uvs = _spherical_uvs(_normalize_vertices(vertices))

    vertices = _normalize_vertices(vertices)

    if texture is None:
        texture = fallback_texture or Image.new("RGB", (512, 512), (180, 160, 150))

    return mesh_to_response(
        vertices.reshape(-1),
        uvs.reshape(-1),
        faces.reshape(-1).astype(np.uint32),
        texture,
        source=source,
    )


def reconstruct_video_hq(
    video_path: str | Path,
    progress: ProgressCb | None = None,
    work_root: str | Path | None = None,
) -> dict[str, Any]:
    status = get_hq_status()
    if not status["hqPipelineAvailable"]:
        raise RuntimeError(
            "HQ pipeline unavailable: " + ", ".join(status.get("hqReasons") or ["unknown"])
        )

    video_path = Path(video_path)
    cleanup = False
    if work_root is None:
        work_root = Path(tempfile.mkdtemp(prefix="elviora-hq-"))
        cleanup = True
    else:
        work_root = Path(work_root)
        work_root.mkdir(parents=True, exist_ok=True)

    try:
        images_dir = work_root / "images"
        if progress:
            progress(0.05, "frames", "Extracting keyframes from orbit video")
        frames = extract_keyframes(video_path, images_dir)
        frontal = pick_frontal_frame(frames)
        fallback_tex = Image.open(frontal).convert("RGB")

        mesh_path = run_colmap_openmvs(
            images_dir,
            work_root / "recon",
            progress=progress,
        )
        if progress:
            progress(0.96, "export", "Encoding mesh for viewer")
        result = mesh_file_to_response(mesh_path, fallback_texture=fallback_tex)
        result["frameCount"] = len(frames)
        result["meshPath"] = str(mesh_path)
        if progress:
            progress(1.0, "done", "HQ reconstruction complete")
        return result
    finally:
        if cleanup:
            # Keep artifacts if ELVIORA_HQ_KEEP=1 for debugging
            if os.environ.get("ELVIORA_HQ_KEEP", "").lower() not in ("1", "true"):
                shutil.rmtree(work_root, ignore_errors=True)
