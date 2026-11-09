import { FILLER_REGIONS } from "@/features/procedures/fillers/regions";
import type { FillerProcedure } from "@/features/procedures/fillers/types";
import type { FaceLandmark } from "@/features/analysis/types";

import type { FaceMeshData, ProcedureDefinition } from "../core/types";
import { masksForRegion, mirrorField } from "./flame-regions";
import {
  buildVertexNeighbours,
  cloneMesh,
  computeVertexNormals,
  faceAreasMm2,
  smoothVertexField
} from "./mesh-utils";
import { resolveRegionField, scaleRadiusForTopology } from "./mesh-topology";

export interface MeshFillerParams {
  volume: number;
  projection: number;
  width: number;
  softness: number;
  naturalness: number;
  blendRadius: number;
  symmetry: number;
  intensity: number;
}

export const DEFAULT_MESH_FILLER_PARAMS: MeshFillerParams = {
  volume: 45,
  projection: 50,
  width: 50,
  softness: 60,
  naturalness: 70,
  blendRadius: 55,
  symmetry: 100,
  intensity: 50
};

export interface FillerMetrics {
  /** Volume actually displaced by the mesh, in millilitres. */
  volumeMl: number;
  /** Volume requested before the projection ceiling was applied. */
  requestedMl: number;
  /** Largest outward movement, in millimetres. */
  peakProjectionMm: number;
  /** Clinical ceiling for the region, in millimetres. */
  limitMm: number;
  limited: boolean;
  /** False when the mesh had no FLAME correspondence and mL is meaningless. */
  calibrated: boolean;
}

export interface FillerApplication {
  mesh: FaceMeshData;
  metrics: FillerMetrics | null;
}

function fillerToParams(filler: FillerProcedure): MeshFillerParams {
  return { ...filler.params, volume: filler.amount };
}

/**
 * Volume displaced per unit of amplitude.
 *
 * Sweeping a surface patch outward by `d` along the normal adds roughly
 * `area * d` of volume, so summing `area * (weight * axis-dot-normal)` over the
 * triangles gives the mm³ produced by an amplitude of one mesh unit. Inverting
 * that is what turns the slider into millilitres instead of an arbitrary number.
 */
function volumePerUnitAmplitude(
  mesh: FaceMeshData,
  field: Float32Array,
  directions: Float32Array,
  normals: Float32Array,
  areas: Float32Array,
  mmPerUnit: number
): number {
  const { indices } = mesh;
  let total = 0;

  for (let face = 0; face < areas.length; face += 1) {
    let contribution = 0;
    for (let corner = 0; corner < 3; corner += 1) {
      const vertex = indices[face * 3 + corner];
      const weight = field[vertex];
      if (weight <= 0) {
        continue;
      }
      const i = vertex * 3;
      const alignment =
        directions[i] * normals[i] +
        directions[i + 1] * normals[i + 1] +
        directions[i + 2] * normals[i + 2];
      contribution += weight * Math.max(alignment, 0);
    }
    total += areas[face] * (contribution / 3);
  }

  // areas are mm², amplitude is in mesh units, so one factor converts to mm.
  return total * mmPerUnit;
}

export class FillerEngine {
  applyFillerWithMetrics(
    mesh: FaceMeshData,
    filler: FillerProcedure,
    landmarks: FaceLandmark[],
    imageWidth: number,
    _imageHeight: number
  ): FillerApplication {
    if (!filler.visible || filler.amount <= 0) {
      return { mesh, metrics: null };
    }

    const config = FILLER_REGIONS[filler.regionId];
    const params = fillerToParams(filler);

    const field = resolveRegionField(mesh, filler.regionId, {
      landmarks,
      landmarkIndices: config.landmarkIndices,
      radiusUv: scaleRadiusForTopology(
        mesh,
        config.radius * (0.65 + params.blendRadius / 200) * (params.width / 50)
      )
    });

    const result = cloneMesh(mesh);
    const normals = computeVertexNormals(result);
    const vertexCount = result.vertices.length / 3;

    let weights: Float32Array = new Float32Array(field.weights);

    // Volume is fixed by the dose, so width and projection trade against each
    // other through the shape of the field rather than its magnitude.
    const exponent = Math.min(
      3,
      Math.max(
        0.5,
        Math.pow(100 / Math.max(params.width, 10), 0.6) *
          (0.7 + params.projection / 167)
      )
    );
    if (Math.abs(exponent - 1) > 0.01) {
      for (let i = 0; i < weights.length; i += 1) {
        if (weights[i] > 0) {
          weights[i] = Math.pow(weights[i], exponent);
        }
      }
    }

    const smoothingPasses = Math.round((params.softness / 100) * 4);
    if (smoothingPasses > 0) {
      weights = smoothVertexField(
        weights,
        buildVertexNeighbours(result),
        smoothingPasses
      );
    }

    if (params.symmetry > 5) {
      const reflected = mirrorField(result, weights);
      if (reflected) {
        const blend = params.symmetry / 100;
        for (let i = 0; i < weights.length; i += 1) {
          weights[i] = Math.max(weights[i], reflected[i] * blend);
        }
      }
    }

    // Per-vertex injection axis: bone-backed sites push along their own axis,
    // soft tissue bulges along the surface.
    const directions = new Float32Array(vertexCount * 3);
    const axis = field.direction ?? { x: 0, y: 0, z: 1 };
    const normalBlend = field.anatomical ? field.normalBlend : 1;

    for (let vertex = 0; vertex < vertexCount; vertex += 1) {
      const i = vertex * 3;
      let dx = normals[i] * normalBlend + axis.x * (1 - normalBlend);
      let dy = normals[i + 1] * normalBlend + axis.y * (1 - normalBlend);
      let dz = normals[i + 2] * normalBlend + axis.z * (1 - normalBlend);
      const length = Math.hypot(dx, dy, dz) || 1;
      dx /= length;
      dy /= length;
      dz /= length;
      directions[i] = dx;
      directions[i + 1] = dy;
      directions[i + 2] = dz;
    }

    const masks = masksForRegion(filler.regionId);
    const mmPerUnit = mesh.mmPerUnit;
    const calibrated = field.anatomical && Boolean(mmPerUnit) && masks.length > 0;

    let amplitude: number;
    let metrics: FillerMetrics | null = null;

    if (calibrated && mmPerUnit) {
      const typicalMl =
        masks.reduce((sum, mask) => sum + mask.typicalMl, 0) / masks.length;
      const requestedMl =
        typicalMl * (params.volume / 50) * (params.intensity / 50);

      const perUnit = volumePerUnitAmplitude(
        result,
        weights,
        directions,
        normals,
        faceAreasMm2(result, mmPerUnit),
        mmPerUnit
      );
      amplitude = perUnit > 1e-6 ? (requestedMl * 1000) / perUnit : 0;

      // Higher naturalness holds further back from the anatomical ceiling.
      // Softened from 35% → 18% so planning previews still read on-screen
      // (runtime probe: mmPerUnit≈227 makes 3 mm ≈ 0.013 mesh units).
      const limitMm =
        (field.maxProjectionMm ?? 4) * (1 - 0.18 * (params.naturalness / 100));
      let peak = 0;
      for (let i = 0; i < weights.length; i += 1) {
        if (weights[i] > peak) {
          peak = weights[i];
        }
      }
      const peakMm = amplitude * peak * mmPerUnit;
      const limited = peakMm > limitMm;
      if (limited && peakMm > 1e-6) {
        amplitude *= limitMm / peakMm;
      }

      metrics = {
        volumeMl: (amplitude * perUnit) / 1000,
        requestedMl,
        peakProjectionMm: Math.min(peakMm, limitMm),
        limitMm,
        limited,
        calibrated: true
      };
    } else {
      // No FLAME correspondence (or regions still loading). Image-relative
      // scaling is nearly invisible on fitted FLAME meshes (~head in ~2 units).
      const flameScale =
        mmPerUnit && mmPerUnit > 0
          ? 9.5 / mmPerUnit
          : vertexCount >= 4000
            ? 0.12
            : (config.maxDisplacement / Math.max(imageWidth, 1)) * 10;
      amplitude =
        (params.volume / 100) *
        flameScale *
        (0.7 + params.projection / 100) *
        (params.intensity / 50) *
        (0.85 + 0.15 * (params.naturalness / 100));
    }

    // Clinical aesthetics calibration.
    // Caps peak projection to natural, safe anatomical boundaries
    // so the 3D face never deforms into a bloated caricature.
    if (amplitude > 0 && mmPerUnit) {
      const peakWeight = weights.reduce((max, w) => (w > max ? w : max), 0);
      if (peakWeight > 1e-6) {
        let peakMm = amplitude * peakWeight * mmPerUnit;
        
        // Strict clinical anatomical ceilings (in millimeters)
        const regionCapMm: Record<string, number> = {
          lip: 2.0,
          jaw: 2.6,
          chin: 2.8,
          malar: 2.4,
          cheek: 2.4,
          nasolabial: 1.4,
          marionette: 1.4,
          temple: 1.8,
          tear_trough: 0.9,
          forehead: 1.5,
          glabella: 1.2
        };

        const maxAllowedMm = regionCapMm[filler.regionId] ?? Math.min(2.5, field.maxProjectionMm ?? 2.5);

        // Gentle slider intensity scaling without bloated multipliers
        const slider =
          (Math.min(100, Math.max(0, params.volume)) / 100) *
          (Math.min(100, Math.max(0, params.intensity)) / 100);

        // At slider=0, minimal effect; at slider=1.0, maximum clinical cap
        const clinicalTargetMm = Math.min(peakMm, maxAllowedMm * Math.max(0.2, slider));
        
        if (peakMm > maxAllowedMm) {
          amplitude *= maxAllowedMm / peakMm;
        } else if (clinicalTargetMm > 0 && Math.abs(peakMm - clinicalTargetMm) > 0.05) {
          amplitude *= clinicalTargetMm / Math.max(0.01, peakMm);
        }
      }
    }

    // #region agent log
    {
      let peakWeight = 0;
      let nonZero = 0;
      for (let i = 0; i < weights.length; i += 1) {
        if (weights[i] > peakWeight) peakWeight = weights[i];
        if (weights[i] > 0.05) nonZero += 1;
      }
      void import("@/lib/agent-debug-log").then(({ agentDebugLog }) =>
        agentDebugLog({
          hypothesisId: "C",
          location: "FillerEngine.ts:applyFillerWithMetrics",
          message: "amplitude resolved before displacement",
          data: {
            regionId: filler.regionId,
            requestedAmount: filler.amount,
            calibrated,
            anatomicalField: field.anatomical,
            mmPerUnit: mmPerUnit ?? null,
            maskCount: masks.length,
            exponent: Number(exponent.toFixed(3)),
            smoothingPasses,
            peakWeight: Number(peakWeight.toFixed(4)),
            verticesAbove005: nonZero,
            amplitude: Number(amplitude.toFixed(6)),
            peakDisplacementMm: mmPerUnit
              ? Number((amplitude * peakWeight * mmPerUnit).toFixed(3))
              : null,
            metricsVolumeMl: metrics ? Number(metrics.volumeMl.toFixed(3)) : null,
            metricsLimited: metrics?.limited ?? null,
            limitMm: metrics?.limitMm ?? null,
            visualGainApplied: true
          },
          runId: "post-fix"
        })
      );
    }
    // #endregion

    if (amplitude === 0) {
      return { mesh, metrics };
    }

    const vertices = result.vertices;
    for (let vertex = 0; vertex < vertexCount; vertex += 1) {
      const weight = weights[vertex];
      if (weight <= 0) {
        continue;
      }
      const i = vertex * 3;
      const displacement = amplitude * weight;
      vertices[i] += directions[i] * displacement;
      vertices[i + 1] += directions[i + 1] * displacement;
      vertices[i + 2] += directions[i + 2] * displacement;
    }

    result.normals = computeVertexNormals(result);
    return { mesh: result, metrics };
  }

  applyFiller(
    mesh: FaceMeshData,
    filler: FillerProcedure,
    landmarks: FaceLandmark[],
    imageWidth: number,
    imageHeight: number
  ): FaceMeshData {
    return this.applyFillerWithMetrics(
      mesh,
      filler,
      landmarks,
      imageWidth,
      imageHeight
    ).mesh;
  }

  applyAllWithMetrics(
    mesh: FaceMeshData,
    fillers: FillerProcedure[],
    landmarks: FaceLandmark[],
    imageWidth: number,
    imageHeight: number
  ): { mesh: FaceMeshData; metrics: Record<string, FillerMetrics> } {
    let current = mesh;
    const metrics: Record<string, FillerMetrics> = {};

    for (const filler of fillers) {
      const applied = this.applyFillerWithMetrics(
        current,
        filler,
        landmarks,
        imageWidth,
        imageHeight
      );
      current = applied.mesh;
      if (applied.metrics) {
        metrics[filler.id] = applied.metrics;
      }
    }

    return { mesh: current, metrics };
  }

  applyAll(
    mesh: FaceMeshData,
    fillers: FillerProcedure[],
    landmarks: FaceLandmark[],
    imageWidth: number,
    imageHeight: number
  ): FaceMeshData {
    return this.applyAllWithMetrics(
      mesh,
      fillers,
      landmarks,
      imageWidth,
      imageHeight
    ).mesh;
  }

  fromProcedureDefinition(
    mesh: FaceMeshData,
    procedure: ProcedureDefinition,
    landmarks: FaceLandmark[],
    imageWidth: number,
    imageHeight: number
  ): FaceMeshData {
    const filler: FillerProcedure = {
      id: procedure.id,
      regionId: procedure.regionId as FillerProcedure["regionId"],
      label: procedure.id,
      amount: procedure.params.volume ?? 45,
      visible: procedure.visible,
      params: {
        projection: procedure.params.projection ?? 50,
        width: procedure.params.width ?? 50,
        softness: procedure.params.softness ?? 60,
        naturalness: procedure.params.naturalness ?? 70,
        blendRadius: procedure.params.blendRadius ?? 55,
        symmetry: procedure.params.symmetry ?? 100,
        intensity: procedure.params.intensity ?? 50
      }
    };

    return this.applyFiller(mesh, filler, landmarks, imageWidth, imageHeight);
  }
}

export const fillerEngine = new FillerEngine();
