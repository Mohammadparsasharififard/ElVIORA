"""
Export reconstructed 3D facial model assets from job JSON to standard formats:
- Wavefront OBJ + MTL (with UVs, normals, indices, and texture references)
- Binary glTF 2.0 (GLB) with PBR materials and embedded textures
- High-res extracted texture maps (Albedo, Normal, Roughness, AO, Wrinkle, Hero photo)
- Wire metadata and JSON payload
"""
import base64
import io
import json
import os
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def compute_vertex_normals(vertices: np.ndarray, faces: np.ndarray) -> np.ndarray:
    """Compute per-vertex area-weighted normals."""
    v0 = vertices[faces[:, 0]]
    v1 = vertices[faces[:, 1]]
    v2 = vertices[faces[:, 2]]
    face_normals = np.cross(v1 - v0, v2 - v0)
    
    vertex_normals = np.zeros_like(vertices, dtype=np.float32)
    for i in range(3):
        np.add.at(vertex_normals, faces[:, i], face_normals)
        
    norms = np.linalg.norm(vertex_normals, axis=1, keepdims=True)
    vertex_normals /= np.maximum(norms, 1e-9)
    return vertex_normals


def export_obj_mtl(
    output_dir: Path,
    stem: str,
    vertices: np.ndarray,
    uvs: np.ndarray,
    faces: np.ndarray,
    normals: np.ndarray,
    texture_filename: str = "albedo.jpg",
    normal_filename: str = "normal_map.png",
) -> tuple[Path, Path]:
    obj_path = output_dir / f"{stem}.obj"
    mtl_path = output_dir / f"{stem}.mtl"
    
    # Write MTL
    mtl_content = (
        "# Reconstructed Face Material\n"
        "newmtl face_material\n"
        "Ka 1.0 1.0 1.0\n"
        "Kd 1.0 1.0 1.0\n"
        "Ks 0.2 0.2 0.2\n"
        "Ns 30.0\n"
        "d 1.0\n"
        "illum 2\n"
        f"map_Kd {texture_filename}\n"
        f"bump {normal_filename}\n"
    )
    mtl_path.write_text(mtl_content, encoding="utf-8")
    
    # Write OBJ
    with open(obj_path, "w", encoding="utf-8") as f:
        f.write(f"# ELVIORA 3D Reconstruction Model - {stem}\n")
        f.write(f"mtllib {stem}.mtl\n")
        f.write("o ReconstructedFace\n\n")
        
        # Vertices
        for v in vertices:
            f.write(f"v {v[0]:.6f} {v[1]:.6f} {v[2]:.6f}\n")
        f.write("\n")
        
        # UVs (flip v for standard OBJ convention where v=0 is bottom, FLAME uses row 0 = v=0, but OBJ texture coords are bottom-left)
        for uv in uvs:
            f.write(f"vt {uv[0]:.6f} {uv[1]:.6f}\n")
        f.write("\n")
        
        # Normals
        for n in normals:
            f.write(f"vn {n[0]:.6f} {n[1]:.6f} {n[2]:.6f}\n")
        f.write("\n")
        
        # Faces (1-based indices)
        f.write("usemtl face_material\n")
        f.write("s 1\n")
        for face in faces:
            # v/vt/vn
            i0, i1, i2 = face + 1
            f.write(f"f {i0}/{i0}/{i0} {i1}/{i1}/{i1} {i2}/{i2}/{i2}\n")
            
    return obj_path, mtl_path


def create_glb(
    output_path: Path,
    vertices: np.ndarray,
    uvs: np.ndarray,
    faces: np.ndarray,
    normals: np.ndarray,
    albedo_bytes: bytes,
    normal_bytes: bytes | None = None,
    roughness_bytes: bytes | None = None,
) -> Path:
    """Create a self-contained binary glTF 2.0 (.glb) file."""
    # Convert types
    indices_bytes = faces.astype(np.uint32).tobytes()
    pos_bytes = vertices.astype(np.float32).tobytes()
    norm_bytes = normals.astype(np.float32).tobytes()
    # In glTF, UV origin is top-left, while FLAME export UVs row 0 is v=0 (bottom).
    # glTF standard: (u, 1-v)
    gltf_uvs = np.zeros_like(uvs, dtype=np.float32)
    gltf_uvs[:, 0] = uvs[:, 0]
    gltf_uvs[:, 1] = 1.0 - uvs[:, 1]
    uv_bytes = gltf_uvs.astype(np.float32).tobytes()

    bin_chunks = []
    buffer_views = []
    offset = 0

    def add_buffer_view(data: bytes, target: int | None = None) -> int:
        nonlocal offset
        view_idx = len(buffer_views)
        length = len(data)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": offset,
            "byteLength": length,
            **({"target": target} if target is not None else {})
        })
        bin_chunks.append(data)
        # Pad to 4 bytes
        padding = (4 - (length % 4)) % 4
        if padding > 0:
            bin_chunks.append(b"\x00" * padding)
            length += padding
        offset += length
        return view_idx

    # 1. Indices (ELEMENT_ARRAY_BUFFER = 34963)
    idx_view = add_buffer_view(indices_bytes, 34963)
    # 2. Positions (ARRAY_BUFFER = 34962)
    pos_view = add_buffer_view(pos_bytes, 34962)
    # 3. Normals (ARRAY_BUFFER = 34962)
    norm_view = add_buffer_view(norm_bytes, 34962)
    # 4. UVs (ARRAY_BUFFER = 34962)
    uv_view = add_buffer_view(uv_bytes, 34962)
    # 5. Albedo image
    albedo_view = add_buffer_view(albedo_bytes)
    # 6. Normal map image
    normal_view = add_buffer_view(normal_bytes) if normal_bytes else None

    # Accessors
    accessors = [
        # 0: Indices (SCALAR, UNSIGNED_INT)
        {
            "bufferView": idx_view,
            "byteOffset": 0,
            "componentType": 5125, # UNSIGNED_INT
            "count": len(faces) * 3,
            "type": "SCALAR",
            "max": [int(faces.max())],
            "min": [int(faces.min())],
        },
        # 1: Positions (VEC3, FLOAT)
        {
            "bufferView": pos_view,
            "byteOffset": 0,
            "componentType": 5126, # FLOAT
            "count": len(vertices),
            "type": "VEC3",
            "max": [float(v) for v in vertices.max(axis=0)],
            "min": [float(v) for v in vertices.min(axis=0)],
        },
        # 2: Normals (VEC3, FLOAT)
        {
            "bufferView": norm_view,
            "byteOffset": 0,
            "componentType": 5126, # FLOAT
            "count": len(normals),
            "type": "VEC3",
            "max": [float(v) for v in normals.max(axis=0)],
            "min": [float(v) for v in normals.min(axis=0)],
        },
        # 3: UVs (VEC2, FLOAT)
        {
            "bufferView": uv_view,
            "byteOffset": 0,
            "componentType": 5126, # FLOAT
            "count": len(gltf_uvs),
            "type": "VEC2",
            "max": [float(v) for v in gltf_uvs.max(axis=0)],
            "min": [float(v) for v in gltf_uvs.min(axis=0)],
        },
    ]

    # Images & Textures
    images = [{"bufferView": albedo_view, "mimeType": "image/jpeg"}]
    textures = [{"sampler": 0, "source": 0}]
    
    if normal_view is not None:
        images.append({"bufferView": normal_view, "mimeType": "image/png"})
        textures.append({"sampler": 0, "source": len(images) - 1})

    samplers = [{
        "magFilter": 9729, # LINEAR
        "minFilter": 9987, # LINEAR_MIPMAP_LINEAR
        "wrapS": 10497,    # REPEAT
        "wrapT": 10497     # REPEAT
    }]

    material = {
        "name": "FaceSkinMaterial",
        "pbrMetallicRoughness": {
            "baseColorTexture": {"index": 0},
            "metallicFactor": 0.0,
            "roughnessFactor": 0.65,
        },
        "doubleSided": True,
    }
    if normal_view is not None:
        material["normalTexture"] = {"index": 1, "scale": 1.0}

    gltf_json = {
        "asset": {"version": "2.0", "generator": "ELVIORA FLAME Multi-View Reconstructor"},
        "scene": 0,
        "scenes": [{"name": "DefaultScene", "nodes": [0]}],
        "nodes": [{"name": "FaceMeshNode", "mesh": 0}],
        "meshes": [{
            "name": "ReconstructedFaceMesh",
            "primitives": [{
                "attributes": {
                    "POSITION": 1,
                    "NORMAL": 2,
                    "TEXCOORD_0": 3,
                },
                "indices": 0,
                "material": 0,
                "mode": 4, # TRIANGLES
            }]
        }],
        "materials": [material],
        "textures": textures,
        "images": images,
        "samplers": samplers,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": offset}],
    }

    json_str = json.dumps(gltf_json, separators=(",", ":"))
    json_bytes = json_str.encode("utf-8")
    # Pad JSON to 4-byte boundary with spaces
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    json_bytes += b" " * json_pad

    bin_data = b"".join(bin_chunks)

    # GLB Header (12 bytes)
    magic = 0x46546C67  # 'glTF'
    version = 2
    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_data)

    header = struct.pack("<III", magic, version, total_length)
    chunk0_header = struct.pack("<II", len(json_bytes), 0x4E4F534A) # 'JSON'
    chunk1_header = struct.pack("<II", len(bin_data), 0x004E4942)   # 'BIN\x00'

    with open(output_path, "wb") as f:
        f.write(header)
        f.write(chunk0_header)
        f.write(json_bytes)
        f.write(chunk1_header)
        f.write(bin_data)

    return output_path


def export_reconstruction_assets(job_id: str):
    job_file = Path("services/reconstruction/var/jobs") / f"{job_id}.json"
    if not job_file.is_file():
        raise FileNotFoundError(f"Job file not found: {job_file}")

    with open(job_file, "r", encoding="utf-8") as f:
        job = json.load(f)

    result = job.get("result")
    if not result:
        raise ValueError("Job has no result field")

    # Geometry
    vertices = np.frombuffer(base64.b64decode(result["vertices"]), dtype=np.float32).reshape(-1, 3)
    uvs = np.frombuffer(base64.b64decode(result["uvs"]), dtype=np.float32).reshape(-1, 2)
    indices = np.frombuffer(base64.b64decode(result["indices"]), dtype=np.uint32).reshape(-1, 3)

    normals = compute_vertex_normals(vertices, indices)

    print(f"Decoded geometry: {len(vertices)} vertices, {len(uvs)} UVs, {len(indices)} faces")

    # Decode textures
    texture_bytes_map = {}
    for key, filename in [
        ("texture", "albedo.jpg"),
        ("normalMap", "normal_map.png"),
        ("roughnessMap", "roughness_map.jpg"),
        ("aoMap", "ao_map.jpg"),
        ("wrinkleMap", "wrinkle_map.jpg"),
        ("heroPhoto", "hero_photo.jpg"),
    ]:
        data_url = result.get(key, "")
        if data_url.startswith("data:"):
            _, b64 = data_url.split(",", 1)
            raw = base64.b64decode(b64)
            texture_bytes_map[filename] = raw

    # Target export directories
    dirs_to_export = [
        Path("services/reconstruction/var/jobs") / job_id,
        Path("public/models/reconstructed"),
    ]

    for out_dir in dirs_to_export:
        out_dir.mkdir(parents=True, exist_ok=True)
        print(f"\n--- Exporting to {out_dir} ---")

        # 1. Save extracted texture maps
        for filename, data in texture_bytes_map.items():
            dest = out_dir / filename
            dest.write_bytes(data)
            print(f"Wrote texture: {dest} ({len(data)} bytes)")

        # 2. Export Wavefront OBJ + MTL
        obj_path, mtl_path = export_obj_mtl(
            out_dir,
            "reconstructed_face",
            vertices,
            uvs,
            indices,
            normals,
            texture_filename="albedo.jpg",
            normal_filename="normal_map.png",
        )
        print(f"Wrote OBJ: {obj_path} ({obj_path.stat().st_size} bytes)")
        print(f"Wrote MTL: {mtl_path} ({mtl_path.stat().st_size} bytes)")

        # 3. Export GLB
        albedo_bytes = texture_bytes_map.get("albedo.jpg")
        normal_bytes = texture_bytes_map.get("normal_map.png")
        if albedo_bytes:
            glb_path = out_dir / "reconstructed_face.glb"
            create_glb(glb_path, vertices, uvs, indices, normals, albedo_bytes, normal_bytes)
            print(f"Wrote GLB: {glb_path} ({glb_path.stat().st_size} bytes)")

        # 4. Save metadata.json
        meta = {
            "jobId": job_id,
            "status": job.get("status"),
            "stage": job.get("stage"),
            "source": result.get("source"),
            "vertexCount": int(len(vertices)),
            "faceCount": int(len(indices)),
            "atlasSize": result.get("atlasSize"),
            "textureCoverage": result.get("textureCoverage"),
            "landmarkErrorPx": result.get("landmarkErrorPx"),
            "viewCount": result.get("viewCount"),
            "views": result.get("views"),
            "coverageDeg": result.get("coverageDeg"),
            "framesScanned": result.get("framesScanned"),
            "facesFound": result.get("facesFound"),
            "captureWarnings": result.get("captureWarnings"),
            "mmPerUnit": result.get("mmPerUnit"),
            "heroCamera": result.get("heroCamera"),
            "files": {
                "obj": "reconstructed_face.obj",
                "mtl": "reconstructed_face.mtl",
                "glb": "reconstructed_face.glb",
                "albedo": "albedo.jpg",
                "normalMap": "normal_map.png",
                "roughnessMap": "roughness_map.jpg",
                "aoMap": "ao_map.jpg",
                "wrinkleMap": "wrinkle_map.jpg",
                "heroPhoto": "hero_photo.jpg",
            }
        }
        meta_path = out_dir / "metadata.json"
        meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
        print(f"Wrote metadata: {meta_path}")

    print("\nExport completed successfully!")


if __name__ == "__main__":
    job_id = sys.argv[1] if len(sys.argv) > 1 else "f728beb9-2faf-4061-94d3-81d7fa9a83fd"
    export_reconstruction_assets(job_id)
