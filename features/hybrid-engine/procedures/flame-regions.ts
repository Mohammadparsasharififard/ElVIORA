import { decodeFloat32Array, decodeUint32Array } from "../adapters/mesh-decode";
import type { FaceMeshData, Vector3 } from "../core/types";

/**
 * Anatomical region masks for the FLAME topology.
 *
 * The service resolves these once against the neutral template and serves them
 * from `/api/reconstruct/regions`. They are identical for every patient because
 * the topology is fixed, so they are fetched once and cached for the session.
 */

export interface FlameRegionMask {
  id: string;
  label: string;
  side: "left" | "right" | "center";
  radiusMm: number;
  maxProjectionMm: number;
  typicalMl: number;
  /** 0 follows the region's own axis, 1 follows the surface normal. */
  normalBlend: number;
  direction: Vector3;
  /** FLAME vertex indices touched by this region. */
  indices: Uint32Array;
  /** 0..1 influence per entry of `indices`. */
  weights: Float32Array;
}

export interface FlameTopologyRegions {
  vertexCount: number;
  mmPerUnit: number;
  mirrorIndex: Uint32Array;
  faceAreasMm2: Float32Array;
  regions: Map<string, FlameRegionMask>;
}

interface RegionsApiResponse {
  vertexCount: number;
  mmPerUnit: number;
  mirrorIndex: string;
  faceAreasMm2: string;
  regions: Array<{
    id: string;
    label: string;
    side: "left" | "right" | "center";
    radiusMm: number;
    maxProjectionMm: number;
    typicalMl: number;
    normalBlend: number;
    direction: number[];
    indices: string;
    weights: string;
  }>;
}

let cached: FlameTopologyRegions | null = null;
let pending: Promise<FlameTopologyRegions | null> | null = null;

export function getCachedRegions(): FlameTopologyRegions | null {
  return cached;
}

export async function loadFlameRegions(): Promise<FlameTopologyRegions | null> {
  if (cached) {
    return cached;
  }
  if (pending) {
    return pending;
  }

  pending = (async () => {
    try {
      const response = await fetch("/api/reconstruct/regions");
      if (!response.ok) {
        return null;
      }
      const payload = (await response.json()) as RegionsApiResponse;
      const regions = new Map<string, FlameRegionMask>();
      for (const region of payload.regions) {
        regions.set(region.id, {
          id: region.id,
          label: region.label,
          side: region.side,
          radiusMm: region.radiusMm,
          maxProjectionMm: region.maxProjectionMm,
          typicalMl: region.typicalMl,
          normalBlend: region.normalBlend,
          direction: {
            x: region.direction[0],
            y: region.direction[1],
            z: region.direction[2]
          },
          indices: decodeUint32Array(region.indices),
          weights: decodeFloat32Array(region.weights)
        });
      }

      cached = {
        vertexCount: payload.vertexCount,
        mmPerUnit: payload.mmPerUnit,
        mirrorIndex: decodeUint32Array(payload.mirrorIndex),
        faceAreasMm2: decodeFloat32Array(payload.faceAreasMm2),
        regions
      };
      return cached;
    } catch {
      return null;
    } finally {
      pending = null;
    }
  })();

  return pending;
}

export function supportsFlameRegions(mesh: FaceMeshData): boolean {
  return Boolean(mesh.sourceIndex && cached);
}

/**
 * Expand a template mask onto the exported mesh.
 *
 * UV seams duplicate vertices, so several mesh vertices can share one FLAME
 * index; every duplicate must receive the same weight or the surface tears along
 * the seam when it deforms.
 */
export function expandMaskToMesh(
  mesh: FaceMeshData,
  mask: FlameRegionMask
): Float32Array {
  const vertexCount = mesh.vertices.length / 3;
  const perMeshVertex = new Float32Array(vertexCount);
  const sourceIndex = mesh.sourceIndex;
  if (!sourceIndex) {
    return perMeshVertex;
  }

  const byFlameIndex = new Map<number, number>();
  for (let i = 0; i < mask.indices.length; i += 1) {
    byFlameIndex.set(mask.indices[i], mask.weights[i]);
  }

  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    const weight = byFlameIndex.get(sourceIndex[vertex]);
    if (weight !== undefined) {
      perMeshVertex[vertex] = weight;
    }
  }

  return perMeshVertex;
}

/**
 * Reflect a per-vertex field across the midline.
 *
 * Goes through FLAME indices rather than positions, so it is exact even after
 * the mesh has been deformed asymmetrically.
 */
export function mirrorField(
  mesh: FaceMeshData,
  field: Float32Array
): Float32Array | null {
  if (!cached || !mesh.sourceIndex) {
    return null;
  }

  const sourceIndex = mesh.sourceIndex;
  const byFlameIndex = new Float32Array(cached.vertexCount);
  for (let vertex = 0; vertex < field.length; vertex += 1) {
    const flameIndex = sourceIndex[vertex];
    if (field[vertex] > byFlameIndex[flameIndex]) {
      byFlameIndex[flameIndex] = field[vertex];
    }
  }

  const reflected = new Float32Array(field.length);
  for (let vertex = 0; vertex < field.length; vertex += 1) {
    reflected[vertex] = byFlameIndex[cached.mirrorIndex[sourceIndex[vertex]]];
  }
  return reflected;
}

/** Mirror a mask across the midline using FLAME's symmetric correspondence. */
export function mirrorMask(mask: FlameRegionMask): FlameRegionMask | null {
  if (!cached) {
    return null;
  }
  const mirrored = new Uint32Array(mask.indices.length);
  for (let i = 0; i < mask.indices.length; i += 1) {
    mirrored[i] = cached.mirrorIndex[mask.indices[i]];
  }
  return {
    ...mask,
    id: `${mask.id}-mirrored`,
    indices: mirrored,
    weights: mask.weights,
    direction: { ...mask.direction, x: -mask.direction.x }
  };
}

/**
 * Region id used by the procedure stores mapped to the mask that should drive
 * it. Bilateral treatments resolve to a left/right pair.
 */
export const REGION_ALIASES: Record<string, string[]> = {
  lip: ["lip"],
  chin: ["chin"],
  nose: ["nose"],
  temple: ["temple-left", "temple-right"],
  cheek: ["malar-left", "malar-right"],
  malar: ["malar-left", "malar-right"],
  jaw: ["jawline-left", "jawline-right"],
  "tear-trough": ["tear-trough"],
  forehead: ["forehead"],
  glabella: ["glabella"],
  "crows-feet": ["crows-feet-left", "crows-feet-right"],
  "brow-lift": ["brow-left", "brow-right"],
  "bunny-lines": ["nose"],
  nasolabial: ["nasolabial-left", "nasolabial-right"],
  marionette: ["pre-jowl-left", "pre-jowl-right"],
  submalar: ["submalar-left", "submalar-right"],
  "pre-jowl": ["pre-jowl-left", "pre-jowl-right"],
  "lip-upper": ["lip-upper"],
  "lip-lower": ["lip-lower"],
  // Muscle aliases for Botox engine
  frontalis: ["forehead"],
  corrugator: ["glabella"],
  procerus: ["glabella"],
  "orbicularis-oculi": ["crows-feet-left", "crows-feet-right"],
  nasalis: ["nose"],
  dao: ["pre-jowl-left", "pre-jowl-right"],
  mentalis: ["chin"],
  masseter: ["jawline-left", "jawline-right"]
};

export function masksForRegion(regionId: string): FlameRegionMask[] {
  if (!cached) {
    return [];
  }
  const ids = REGION_ALIASES[regionId] ?? [regionId];
  return ids
    .map((id) => cached?.regions.get(id))
    .filter((mask): mask is FlameRegionMask => Boolean(mask));
}
