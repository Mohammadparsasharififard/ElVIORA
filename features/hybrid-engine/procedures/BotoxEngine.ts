import type { FaceLandmark } from "@/features/analysis/types";

import type { FaceMeshData, ProcedureDefinition } from "../core/types";
import { mirrorField } from "./flame-regions";
import {
  buildVertexNeighbours,
  cloneMesh,
  computeVertexNormals,
  smoothVertexField
} from "./mesh-utils";
import { resolveRegionField, scaleRadiusForTopology } from "./mesh-topology";

/**
 * Botox is not a volume change, so it must not be modelled as one.
 *
 * Two things actually happen clinically: dynamic creases stop forming, and the
 * muscle stops pulling. Those map onto:
 *
 * 1. Damping the detail normal map inside the treated region, which is what
 *    makes the crease itself fade. This is the dominant visual effect and is
 *    carried per-vertex in `wrinkleDamp` for the skin shader.
 * 2. Locally relaxing the surface's high-frequency geometry, which is the mesh
 *    equivalent of easing the expression back toward neutral there. (The true
 *    expression basis lives in the FLAME model on the server, so this is a
 *    geometric approximation of it rather than a re-evaluation of the basis.)
 *
 * The previous implementation pushed vertices along -Z, which dented the face
 * instead of smoothing it.
 */

const BOTOX_REGIONS: Record<
  string,
  { landmarkIndices: number[]; radius: number; mode: "relax" | "elevate" }
> = {
  forehead: {
    landmarkIndices: [10, 67, 69, 103, 108, 151, 297, 299, 332, 337],
    radius: 0.12,
    mode: "relax"
  },
  glabella: {
    landmarkIndices: [8, 9, 107, 336],
    radius: 0.06,
    mode: "relax"
  },
  procerus: {
    landmarkIndices: [168, 6, 197],
    radius: 0.05,
    mode: "relax"
  },
  "crows-feet": {
    landmarkIndices: [33, 133, 263, 362],
    radius: 0.07,
    mode: "relax"
  },
  "bunny-lines": {
    landmarkIndices: [168, 197, 417, 168],
    radius: 0.05,
    mode: "relax"
  },
  "brow-lift": {
    landmarkIndices: [70, 63, 105, 300, 293, 334],
    radius: 0.08,
    mode: "elevate"
  },
  dao: {
    landmarkIndices: [214, 212, 57, 434, 432, 287],
    radius: 0.065,
    mode: "relax"
  },
  mentalis: {
    landmarkIndices: [152, 175, 199, 200],
    radius: 0.07,
    mode: "relax"
  },
  masseter: {
    landmarkIndices: [172, 136, 150, 379, 397],
    radius: 0.1,
    mode: "relax"
  }
};

const RELAX_PASSES = 4;
const MAX_BROW_LIFT_MM = 2.5;

export class BotoxEngine {
  applyProcedure(
    mesh: FaceMeshData,
    procedure: ProcedureDefinition,
    landmarks: Array<{ x: number; y: number; z?: number }>,
    _imageWidth: number,
    _imageHeight: number
  ): FaceMeshData {
    if (!procedure.visible) {
      return mesh;
    }

    const region = BOTOX_REGIONS[procedure.regionId];
    if (!region) {
      return mesh;
    }

    const field = resolveRegionField(mesh, procedure.regionId, {
      landmarks: landmarks as FaceLandmark[],
      landmarkIndices: region.landmarkIndices,
      radiusUv: scaleRadiusForTopology(mesh, region.radius)
    });

    if (!field.anatomical) {
      const hasLandmarks = region.landmarkIndices.some(
        (index) => landmarks[index]
      );
      if (!hasLandmarks) {
        return mesh;
      }
    }

    const result = cloneMesh(mesh);
    const vertexCount = result.vertices.length / 3;
    const intensity = (procedure.params.intensity ?? 50) / 100;
    const naturalness = (procedure.params.naturalness ?? 70) / 100;

    let weights: Float32Array = new Float32Array(field.weights);
    const reflected = mirrorField(result, weights);
    if (reflected) {
      // Botox is always dosed bilaterally for these regions.
      for (let i = 0; i < weights.length; i += 1) {
        weights[i] = Math.max(weights[i], reflected[i]);
      }
    }

    const neighbours = buildVertexNeighbours(result);
    weights = smoothVertexField(weights, neighbours, 1);

    // Wrinkle softening via normal-map scale. Floor stays above zero so the
    // patch does not read as plastic, but damp must be strong enough to see.
    const damp = result.wrinkleDamp
      ? Float32Array.from(result.wrinkleDamp)
      : new Float32Array(vertexCount).fill(1);
    const maxDamp = 0.08 + 0.22 * (1 - naturalness);
    for (let vertex = 0; vertex < vertexCount; vertex += 1) {
      if (weights[vertex] <= 0) {
        continue;
      }
      const reduction = 1 - (1 - maxDamp) * intensity * weights[vertex];
      damp[vertex] = Math.min(damp[vertex], reduction);
    }
    result.wrinkleDamp = damp;

    // Local relaxation of high-frequency geometry.
    const vertices = result.vertices;
    const relaxStrength = 0.72 * intensity;
    for (let pass = 0; pass < RELAX_PASSES; pass += 1) {
      const snapshot = Float32Array.from(vertices);
      for (let vertex = 0; vertex < vertexCount; vertex += 1) {
        const weight = weights[vertex];
        if (weight <= 0) {
          continue;
        }
        const adjacent = neighbours[vertex];
        if (adjacent.length === 0) {
          continue;
        }

        let sumX = 0;
        let sumY = 0;
        let sumZ = 0;
        for (let n = 0; n < adjacent.length; n += 1) {
          const j = adjacent[n] * 3;
          sumX += snapshot[j];
          sumY += snapshot[j + 1];
          sumZ += snapshot[j + 2];
        }

        const i = vertex * 3;
        const step = (weight * relaxStrength) / RELAX_PASSES;
        vertices[i] += (sumX / adjacent.length - snapshot[i]) * step;
        vertices[i + 1] += (sumY / adjacent.length - snapshot[i + 1]) * step;
        vertices[i + 2] += (sumZ / adjacent.length - snapshot[i + 2]) * step;
      }
    }

    if (region.mode === "elevate") {
      const normals = computeVertexNormals(result);
      const axis = field.direction ?? { x: 0, y: 1, z: 0 };
      const normalBlend = field.anatomical ? field.normalBlend : 1;
      const mmPerUnit = result.mmPerUnit;
      const lift = mmPerUnit
        ? (MAX_BROW_LIFT_MM * intensity * (0.7 + 0.3 * naturalness)) / mmPerUnit
        : 0.008 * intensity * naturalness;

      for (let vertex = 0; vertex < vertexCount; vertex += 1) {
        const weight = weights[vertex];
        if (weight <= 0) {
          continue;
        }
        const i = vertex * 3;
        let dx = normals[i] * normalBlend + axis.x * (1 - normalBlend);
        let dy = normals[i + 1] * normalBlend + axis.y * (1 - normalBlend);
        let dz = normals[i + 2] * normalBlend + axis.z * (1 - normalBlend);
        // A brow lift is vertical; bias the axis upward regardless of surface.
        dy += 0.9;
        const length = Math.hypot(dx, dy, dz) || 1;
        const displacement = (lift * weight) / length;
        vertices[i] += dx * displacement;
        vertices[i + 1] += dy * displacement;
        vertices[i + 2] += dz * displacement;
      }
    }

    result.normals = computeVertexNormals(result);
    return result;
  }

  applyAll(
    mesh: FaceMeshData,
    procedures: ProcedureDefinition[],
    landmarks: Array<{ x: number; y: number; z?: number }>,
    imageWidth: number,
    imageHeight: number
  ): FaceMeshData {
    return procedures.reduce(
      (current, procedure) =>
        this.applyProcedure(
          current,
          procedure,
          landmarks,
          imageWidth,
          imageHeight
        ),
      mesh
    );
  }
}

export const botoxEngine = new BotoxEngine();
