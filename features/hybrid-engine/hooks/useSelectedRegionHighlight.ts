"use client";

import { useMemo } from "react";

import { FILLER_REGIONS } from "@/features/procedures/fillers/regions";
import { resolveRegionField, scaleRadiusForTopology } from "@/features/hybrid-engine/procedures/mesh-topology";
import { useAnalysisStore } from "@/store/analysis-store";
import { useBotoxStore } from "@/store/botox-store";
import { useFillersStore } from "@/store/fillers-store";
import { useHybridStore } from "@/store/hybrid-store";
import { useThreadLiftStore } from "@/store/threadlift-store";
import { useWorkspaceStore } from "@/store/workspace-store";

import { useFlameRegions } from "./useFlameRegions";

const BOTOX_LANDMARKS: Record<string, number[]> = {
  forehead: [10, 67, 69, 103, 108, 151, 297, 299, 332, 337],
  glabella: [8, 9, 107, 336],
  "crows-feet": [33, 133, 263, 362],
  "bunny-lines": [168, 197, 417, 168],
  "brow-lift": [70, 63, 105, 300, 293, 334]
};

const BOTOX_RADIUS: Record<string, number> = {
  forehead: 0.12,
  glabella: 0.06,
  "crows-feet": 0.07,
  "bunny-lines": 0.05,
  "brow-lift": 0.08
};

const THREAD_LANDMARKS: Record<string, number[]> = {
  jawline: [172, 136, 150, 176, 400, 379],
  "mid-face": [50, 116, 280, 345],
  "fox-eye": [70, 63, 300, 293],
  cheeks: [50, 101, 280, 329]
};

/**
 * Soft per-vertex weights for the currently selected procedure layer,
 * used as an on-mesh highlight cue in the 3D viewport.
 */
export function useSelectedRegionHighlight(): Float32Array | null {
  const selectedLayerId = useWorkspaceStore((state) => state.selectedLayerId);
  const layers = useWorkspaceStore((state) => state.layers);
  const mesh = useHybridStore((state) => state.reconstructedMesh);
  const fillers = useFillersStore((state) => state.fillers);
  const botox = useBotoxStore((state) => state.procedures);
  const threads = useThreadLiftStore((state) => state.threads);
  const landmarks = useAnalysisStore((state) => state.face?.landmarks);
  // Ensure region masks are loaded before resolving anatomical fields.
  useFlameRegions();

  return useMemo(() => {
    if (!mesh || !selectedLayerId) {
      return null;
    }

    const layer = layers.find((item) => item.id === selectedLayerId);
    if (!layer?.procedureKind || !layer.procedureId) {
      return null;
    }

    let regionId: string | null = null;
    let landmarkIndices: number[] = [];
    let radius = 0.08;

    if (layer.procedureKind === "filler") {
      const filler = fillers.find((item) => item.id === layer.procedureId);
      if (!filler) {
        return null;
      }
      regionId = filler.regionId;
      const config = FILLER_REGIONS[filler.regionId];
      landmarkIndices = config.landmarkIndices;
      radius = config.radius;
    } else if (layer.procedureKind === "botox") {
      const procedure = botox.find((item) => item.id === layer.procedureId);
      if (!procedure) {
        return null;
      }
      regionId = procedure.regionId;
      landmarkIndices = BOTOX_LANDMARKS[procedure.regionId] ?? [];
      radius = BOTOX_RADIUS[procedure.regionId] ?? 0.08;
    } else if (layer.procedureKind === "thread-lift") {
      const thread = threads.find((item) => item.id === layer.procedureId);
      if (!thread) {
        return null;
      }
      regionId = thread.regionId;
      landmarkIndices = THREAD_LANDMARKS[thread.regionId] ?? [];
      radius = 0.1;
    }

    if (!regionId) {
      return null;
    }

    const field = resolveRegionField(mesh, regionId, {
      landmarks: landmarks ?? [],
      landmarkIndices,
      radiusUv: scaleRadiusForTopology(mesh, radius)
    });

    return field.weights;
  }, [botox, fillers, landmarks, layers, mesh, selectedLayerId, threads]);
}
