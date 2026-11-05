"use client";

import { useMemo } from "react";

import { cloneMesh } from "@/features/hybrid-engine/procedures/mesh-utils";
import {
  fillerEngine,
  type FillerMetrics
} from "@/features/hybrid-engine/procedures/FillerEngine";
import { threadLiftEngine } from "@/features/hybrid-engine/procedures/ThreadLiftEngine";
import { botoxEngine } from "@/features/hybrid-engine/procedures/BotoxEngine";
import type { FaceMeshData } from "@/features/hybrid-engine/core/types";
import { useAnalysisStore } from "@/store/analysis-store";
import { useBotoxStore } from "@/store/botox-store";
import { useFillersStore } from "@/store/fillers-store";
import { useHybridStore } from "@/store/hybrid-store";
import { useThreadLiftStore } from "@/store/threadlift-store";
import { useUploadStore } from "@/store/upload-store";

import { useFlameRegions } from "./useFlameRegions";

export interface DeformedMeshResult {
  mesh: FaceMeshData | null;
  /** Delivered volume per filler id, only present on an anatomically fitted mesh. */
  fillerMetrics: Record<string, FillerMetrics>;
}

export function useDeformedMeshWithMetrics(): DeformedMeshResult {
  const baseMesh = useHybridStore((state) => state.reconstructedMesh);
  const fillers = useFillersStore((state) => state.fillers);
  const threads = useThreadLiftStore((state) => state.threads);
  const botoxProcedures = useBotoxStore((state) => state.procedures);
  const face = useAnalysisStore((state) => state.face);
  const portrait = useUploadStore((state) => state.portrait);
  const regions = useFlameRegions();

  return useMemo(() => {
    if (!baseMesh) {
      return { mesh: baseMesh, fillerMetrics: {} };
    }

    // On a fitted mesh the region masks carry the anatomy, so 2D landmarks are
    // only needed for the procedural fallback.
    const anatomical = Boolean(regions && baseMesh.sourceIndex);
    if (!anatomical && (!face?.landmarks || !portrait)) {
      return { mesh: baseMesh, fillerMetrics: {} };
    }

    const landmarks = face?.landmarks ?? [];
    const width = portrait?.width ?? 1024;
    const height = portrait?.height ?? 1024;

    let mesh = cloneMesh(baseMesh);
    let touched = false;
    let fillerMetrics: Record<string, FillerMetrics> = {};

    const activeFillers = fillers.filter(
      (filler) => filler.visible && filler.amount > 0
    );

    if (activeFillers.length > 0) {
      const applied = fillerEngine.applyAllWithMetrics(
        mesh,
        activeFillers,
        landmarks,
        width,
        height
      );
      mesh = applied.mesh;
      fillerMetrics = applied.metrics;
      touched = true;
    }

    const activeThreads = threads
      .filter((thread) => thread.visible)
      .map((thread) => thread.vector);

    if (activeThreads.length > 0) {
      mesh = threadLiftEngine.applyAll(mesh, activeThreads);
      touched = true;
    }

    const botoxDefs = botoxProcedures
      .filter((item) => item.visible)
      .map((item) => ({
        id: item.id,
        type: "botox" as const,
        regionId: item.regionId,
        params: {
          intensity: item.intensity,
          naturalness: item.naturalness
        },
        visible: item.visible
      }));

    if (botoxDefs.length > 0) {
      mesh = botoxEngine.applyAll(mesh, botoxDefs, landmarks, width, height);
      touched = true;
    }

    // #region agent log
    {
      let maxDelta = 0;
      const n = Math.min(baseMesh.vertices.length, mesh.vertices.length);
      for (let i = 0; i < n; i += 1) {
        const d = Math.abs(mesh.vertices[i] - baseMesh.vertices[i]);
        if (d > maxDelta) maxDelta = d;
      }
      void import("@/lib/agent-debug-log").then(({ agentDebugLog }) =>
        agentDebugLog({
          hypothesisId: "D",
          location: "useDeformedMesh.ts:useMemo",
          message: "deformation pass finished",
          data: {
            touched,
            anatomical,
            hasRegions: Boolean(regions),
            hasSourceIndex: Boolean(baseMesh.sourceIndex),
            mmPerUnit: baseMesh.mmPerUnit ?? null,
            activeFillers: activeFillers.length,
            fillerIds: activeFillers.map((f) => `${f.regionId}:${f.amount}`),
            activeThreads: activeThreads.length,
            botoxCount: botoxDefs.length,
            landmarkCount: landmarks.length,
            baseVertLen: baseMesh.vertices.length,
            outVertLen: mesh.vertices.length,
            maxVertexDelta: Number(maxDelta.toFixed(6)),
            metricKeys: Object.keys(fillerMetrics)
          }
        })
      );
    }
    // #endregion

    // Touched meshes get a fresh object identity so the viewport always
    // refreshes (React + Three updateMesh) instead of silently no-oping.
    if (!touched) {
      return { mesh: baseMesh, fillerMetrics };
    }

    return {
      mesh: {
        ...mesh,
        // Force downstream identity/change detection even if clone reused buffers.
        vertices: mesh.vertices.slice()
      },
      fillerMetrics
    };
  }, [
    baseMesh,
    botoxProcedures,
    face?.landmarks,
    fillers,
    portrait,
    regions,
    threads
  ]);
}

export function useDeformedMesh(): FaceMeshData | null {
  return useDeformedMeshWithMetrics().mesh;
}
