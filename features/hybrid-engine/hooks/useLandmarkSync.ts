"use client";

import { useEffect } from "react";

import { getEngineRegistry } from "@/lib/engine-registry";
import { useAnalysisStore } from "@/store/analysis-store";
import { useHybridStore } from "@/store/hybrid-store";
import { useUploadStore } from "@/store/upload-store";

import { mediaPipeLandmarkAdapter } from "../adapters/MediaPipeLandmarkAdapter";

export function useLandmarkSync() {
  const face = useAnalysisStore((state) => state.face);
  const portrait = useUploadStore((state) => state.portrait);
  const reconstructedMesh = useHybridStore((state) => state.reconstructedMesh);

  useEffect(() => {
    if (!face?.landmarks || !portrait || !reconstructedMesh) {
      return;
    }

    const sync = mediaPipeLandmarkAdapter.alignLandmarksToMesh(
      face.landmarks,
      reconstructedMesh,
      portrait.width,
      portrait.height
    );

    getEngineRegistry().sceneManager.publishLandmarkSync(sync);
  }, [face?.landmarks, portrait, reconstructedMesh]);
}
