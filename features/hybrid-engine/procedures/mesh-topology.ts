import type { FaceLandmark } from "@/features/analysis/types";
import type { FaceMeshData } from "@/features/hybrid-engine/core/types";

import {
  expandMaskToMesh,
  masksForRegion,
  supportsFlameRegions
} from "./flame-regions";
import { smoothFalloff } from "./mesh-utils";

/**
 * Region influence per vertex.
 *
 * On a fitted FLAME mesh this comes from anatomical masks resolved against the
 * template (see flame-regions.ts): the mask knows which side of the surface a
 * vertex is on and cannot leak through the jaw to the inside of the mouth.
 *
 * The landmark-distance path below is the fallback for the procedural mesh,
 * which has no FLAME correspondence.
 */

/** Procedural grid is ~3072 verts; a fitted FLAME mesh is ~5k. */
const DENSE_MESH_VERTEX_THRESHOLD = 4000;

export function isDenseMesh(mesh: FaceMeshData): boolean {
  return mesh.vertices.length / 3 >= DENSE_MESH_VERTEX_THRESHOLD;
}

export function landmarkToMeshSpace(landmark: {
  x: number;
  y: number;
  z?: number;
}): { x: number; y: number; z: number } {
  return {
    x: (landmark.x - 0.5) * 2,
    y: -(landmark.y - 0.5) * 2,
    z: (landmark.z ?? 0) * 0.35
  };
}

export interface RegionCenter {
  u: number;
  v: number;
  position3d: { x: number; y: number; z: number };
}

export function getRegionLandmarkCenter(
  landmarks: FaceLandmark[],
  landmarkIndices: number[]
): RegionCenter {
  const points = landmarkIndices
    .map((index) => landmarks[index])
    .filter(Boolean);

  if (points.length === 0) {
    return {
      u: 0.5,
      v: 0.5,
      position3d: { x: 0, y: 0, z: 0 }
    };
  }

  const u = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const v = points.reduce((sum, point) => sum + point.y, 0) / points.length;

  const position3d = points.reduce(
    (acc, point) => ({
      x: acc.x + landmarkToMeshSpace(point).x / points.length,
      y: acc.y + landmarkToMeshSpace(point).y / points.length,
      z: acc.z + landmarkToMeshSpace(point).z / points.length
    }),
    { x: 0, y: 0, z: 0 }
  );

  return { u, v, position3d };
}

export interface RegionField {
  /** Influence per mesh vertex, 0..1. */
  weights: Float32Array;
  /** Injection axis when the mask supplies one. */
  direction?: { x: number; y: number; z: number };
  /** How much to follow the surface normal instead of `direction`. */
  normalBlend: number;
  maxProjectionMm?: number;
  anatomical: boolean;
}

/**
 * Resolve a region to a per-vertex influence field.
 *
 * Returns `anatomical: false` when it had to fall back to landmark distance, so
 * callers can drop the mL calibration that only makes sense on a fitted mesh.
 */
export function resolveRegionField(
  mesh: FaceMeshData,
  regionId: string,
  fallback: {
    landmarks: FaceLandmark[];
    landmarkIndices: number[];
    radiusUv: number;
  }
): RegionField {
  const vertexCount = mesh.vertices.length / 3;

  if (supportsFlameRegions(mesh)) {
    const masks = masksForRegion(regionId);
    if (masks.length > 0) {
      const weights = new Float32Array(vertexCount);
      let direction = { x: 0, y: 0, z: 0 };
      let normalBlend = 0;
      let maxProjectionMm = 0;

      for (const mask of masks) {
        const expanded = expandMaskToMesh(mesh, mask);
        for (let i = 0; i < vertexCount; i += 1) {
          if (expanded[i] > weights[i]) {
            weights[i] = expanded[i];
          }
        }
        direction = {
          x: direction.x + mask.direction.x / masks.length,
          y: direction.y + mask.direction.y / masks.length,
          z: direction.z + mask.direction.z / masks.length
        };
        normalBlend += mask.normalBlend / masks.length;
        maxProjectionMm = Math.max(maxProjectionMm, mask.maxProjectionMm);
      }

      // #region agent log
      {
        let maxW = 0;
        let nonZero = 0;
        for (let i = 0; i < weights.length; i += 1) {
          if (weights[i] > maxW) maxW = weights[i];
          if (weights[i] > 0.05) nonZero += 1;
        }
        void import("@/lib/agent-debug-log").then(({ agentDebugLog }) =>
          agentDebugLog({
            hypothesisId: "A",
            location: "mesh-topology.ts:resolveRegionField",
            message: "anatomical region field resolved",
            data: {
              regionId,
              vertexCount,
              maskCount: masks.length,
              maxWeight: Number(maxW.toFixed(4)),
              verticesAbove005: nonZero,
              normalBlend: Number(normalBlend.toFixed(3)),
              maxProjectionMm,
              direction
            }
          })
        );
      }
      // #endregion
      // A left/right pair averages to a pure forward axis, which is correct for
      // a bilateral treatment; per-side masks keep their outward component.
      return {
        weights,
        direction,
        normalBlend,
        maxProjectionMm,
        anatomical: true
      };
    }
  }

  const center = getRegionLandmarkCenter(
    fallback.landmarks,
    fallback.landmarkIndices
  );
  const weights = new Float32Array(vertexCount);
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    weights[vertex] = vertexRegionFalloff(
      mesh,
      vertex,
      center,
      fallback.radiusUv
    );
  }
  // #region agent log
  {
    let maxW = 0;
    let nonZero = 0;
    for (let i = 0; i < weights.length; i += 1) {
      if (weights[i] > maxW) maxW = weights[i];
      if (weights[i] > 0.05) nonZero += 1;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < mesh.vertices.length; i += 3) {
      minX = Math.min(minX, mesh.vertices[i]);
      maxX = Math.max(maxX, mesh.vertices[i]);
      minY = Math.min(minY, mesh.vertices[i + 1]);
      maxY = Math.max(maxY, mesh.vertices[i + 1]);
      minZ = Math.min(minZ, mesh.vertices[i + 2]);
      maxZ = Math.max(maxZ, mesh.vertices[i + 2]);
    }
    void import("@/lib/agent-debug-log").then(({ agentDebugLog }) =>
      agentDebugLog({
        hypothesisId: "B",
        location: "mesh-topology.ts:resolveRegionField-fallback",
        message: "landmark fallback region field",
        data: {
          regionId,
          vertexCount,
          hasSourceIndex: Boolean(mesh.sourceIndex),
          flameRegionsCached: supportsFlameRegions(mesh),
          landmarkCount: fallback.landmarks.length,
          radiusUv: Number(fallback.radiusUv.toFixed(4)),
          denseMesh: isDenseMesh(mesh),
          centerUv: { u: Number(center.u.toFixed(3)), v: Number(center.v.toFixed(3)) },
          centerMeshSpace: {
            x: Number(center.position3d.x.toFixed(3)),
            y: Number(center.position3d.y.toFixed(3)),
            z: Number(center.position3d.z.toFixed(3))
          },
          meshBounds: {
            x: [Number(minX.toFixed(3)), Number(maxX.toFixed(3))],
            y: [Number(minY.toFixed(3)), Number(maxY.toFixed(3))],
            z: [Number(minZ.toFixed(3)), Number(maxZ.toFixed(3))]
          },
          maxWeight: Number(maxW.toFixed(4)),
          verticesAbove005: nonZero
        }
      })
    );
  }
  // #endregion
  return { weights, normalBlend: 1, anatomical: false };
}

export function vertexRegionFalloff(
  mesh: FaceMeshData,
  vertexIndex: number,
  center: RegionCenter,
  radiusUv: number
): number {
  if (isDenseMesh(mesh)) {
    const i = vertexIndex * 3;
    const dx = mesh.vertices[i] - center.position3d.x;
    const dy = mesh.vertices[i + 1] - center.position3d.y;
    const dz = mesh.vertices[i + 2] - center.position3d.z;
    const distance3d = Math.hypot(dx, dy, dz);
    const radius3d = radiusUv * 1.8;
    return smoothFalloff(distance3d, radius3d);
  }

  const u = mesh.uvs[vertexIndex * 2];
  const v = mesh.uvs[vertexIndex * 2 + 1];
  const uvDistance = Math.hypot(u - center.u, v - center.v);
  return smoothFalloff(uvDistance, radiusUv);
}

/** 3D falloff spans more surface than UV falloff at the same radius. */
export function scaleRadiusForTopology(
  mesh: FaceMeshData,
  radiusUv: number
): number {
  return isDenseMesh(mesh) ? radiusUv * 0.85 : radiusUv;
}
