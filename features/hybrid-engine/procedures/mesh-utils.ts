import type { FaceMeshData, Vector3 } from "../core/types";

export function cloneMesh(mesh: FaceMeshData): FaceMeshData {
  return {
    vertices: new Float32Array(mesh.vertices),
    uvs: new Float32Array(mesh.uvs),
    indices: new Uint32Array(mesh.indices),
    normals: mesh.normals ? new Float32Array(mesh.normals) : undefined,
    // Everything below survives deformation unchanged. Dropping any of it
    // silently disables texturing, region masks, or the photo warp downstream.
    texture: mesh.texture,
    normalMap: mesh.normalMap,
    roughnessMap: mesh.roughnessMap,
    aoMap: mesh.aoMap,
    wrinkleMap: mesh.wrinkleMap,
    sourceIndex: mesh.sourceIndex,
    wrinkleDamp: mesh.wrinkleDamp ? new Float32Array(mesh.wrinkleDamp) : undefined,
    mmPerUnit: mesh.mmPerUnit,
    heroCamera: mesh.heroCamera,
    heroPhoto: mesh.heroPhoto
  };
}

/** Vertex adjacency from the index buffer, for smoothing a weight field. */
export function buildVertexNeighbours(mesh: FaceMeshData): Uint32Array[] {
  const vertexCount = mesh.vertices.length / 3;
  const sets: Set<number>[] = Array.from(
    { length: vertexCount },
    () => new Set<number>()
  );

  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i];
    const b = mesh.indices[i + 1];
    const c = mesh.indices[i + 2];
    sets[a].add(b).add(c);
    sets[b].add(a).add(c);
    sets[c].add(a).add(b);
  }

  return sets.map((set) => new Uint32Array(set));
}

/**
 * Blur a per-vertex field across the surface.
 *
 * Region masks have a smoothstep edge, but after the width/projection exponent
 * is applied that edge can become a visible crease. A couple of neighbour
 * averages is what the softness control does physically.
 */
export function smoothVertexField(
  field: Float32Array,
  neighbours: Uint32Array[],
  iterations: number
): Float32Array {
  let current = field;
  for (let pass = 0; pass < iterations; pass += 1) {
    const next = new Float32Array(current.length);
    for (let vertex = 0; vertex < current.length; vertex += 1) {
      const adjacent = neighbours[vertex];
      if (adjacent.length === 0) {
        next[vertex] = current[vertex];
        continue;
      }
      let total = current[vertex];
      for (let i = 0; i < adjacent.length; i += 1) {
        total += current[adjacent[i]];
      }
      next[vertex] = total / (adjacent.length + 1);
    }
    current = next;
  }
  return current;
}

/** Triangle areas in mm², given the mesh's millimetres-per-unit scale. */
export function faceAreasMm2(
  mesh: FaceMeshData,
  mmPerUnit: number
): Float32Array {
  const { vertices, indices } = mesh;
  const areas = new Float32Array(indices.length / 3);
  const scale = mmPerUnit * mmPerUnit;

  for (let face = 0; face < areas.length; face += 1) {
    const ia = indices[face * 3] * 3;
    const ib = indices[face * 3 + 1] * 3;
    const ic = indices[face * 3 + 2] * 3;

    const bx = vertices[ib] - vertices[ia];
    const by = vertices[ib + 1] - vertices[ia + 1];
    const bz = vertices[ib + 2] - vertices[ia + 2];
    const cx = vertices[ic] - vertices[ia];
    const cy = vertices[ic + 1] - vertices[ia + 1];
    const cz = vertices[ic + 2] - vertices[ia + 2];

    const nx = by * cz - bz * cy;
    const ny = bz * cx - bx * cz;
    const nz = bx * cy - by * cx;
    areas[face] = 0.5 * Math.hypot(nx, ny, nz) * scale;
  }

  return areas;
}

export function computeVertexNormals(mesh: FaceMeshData): Float32Array {
  const normals = new Float32Array(mesh.vertices.length);
  const { vertices, indices } = mesh;

  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i] * 3;
    const ib = indices[i + 1] * 3;
    const ic = indices[i + 2] * 3;

    const ax = vertices[ia];
    const ay = vertices[ia + 1];
    const az = vertices[ia + 2];
    const bx = vertices[ib] - ax;
    const by = vertices[ib + 1] - ay;
    const bz = vertices[ib + 2] - az;
    const cx = vertices[ic] - ax;
    const cy = vertices[ic + 1] - ay;
    const cz = vertices[ic + 2] - az;

    const nx = by * cz - bz * cy;
    const ny = bz * cx - bx * cz;
    const nz = bx * cy - by * cx;

    for (const index of [ia, ib, ic]) {
      normals[index] += nx;
      normals[index + 1] += ny;
      normals[index + 2] += nz;
    }
  }

  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= length;
    normals[i + 1] /= length;
    normals[i + 2] /= length;
  }

  return normals;
}

export function getRegionCenterUV(
  mesh: FaceMeshData,
  landmarkIndices: number[],
  _imageWidth: number,
  _imageHeight: number,
  landmarks: Array<{ x: number; y: number }>
): Vector3 {
  const points = landmarkIndices
    .map((index) => landmarks[index])
    .filter(Boolean);

  if (points.length === 0) {
    return { x: 0, y: 0, z: 0 };
  }

  const avgX =
    points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const avgY =
    points.reduce((sum, point) => sum + point.y, 0) / points.length;

  let bestIndex = 0;
  let bestDistance = Infinity;

  for (let i = 0; i < mesh.uvs.length; i += 2) {
    const du = mesh.uvs[i] - avgX;
    const dv = mesh.uvs[i + 1] - avgY;
    const distance = du * du + dv * dv;

    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i / 2;
    }
  }

  const vi = bestIndex * 3;
  return {
    x: mesh.vertices[vi],
    y: mesh.vertices[vi + 1],
    z: mesh.vertices[vi + 2]
  };
}

export function smoothFalloff(distance: number, radius: number): number {
  if (distance >= radius) {
    return 0;
  }

  const t = 1 - distance / radius;
  return t * t * (3 - 2 * t);
}
