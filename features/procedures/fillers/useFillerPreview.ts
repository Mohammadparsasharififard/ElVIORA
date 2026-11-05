"use client";

import { useEffect, useState } from "react";

import type { FaceLandmark } from "@/features/analysis/types";
import { applyFillerSimulation } from "@/features/procedures/fillers/warp";
import type { FillerProcedure } from "@/features/procedures/fillers/types";

export function useFillerPreview(
  source: HTMLImageElement | null,
  landmarks: FaceLandmark[] | null,
  fillers: FillerProcedure[]
) {
  const [previewCanvas, setPreviewCanvas] = useState<HTMLCanvasElement | null>(
    null
  );
  const [previewKey, setPreviewKey] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (!source || !landmarks) {
      setPreviewCanvas(null);
      return;
    }

    const activeFillers = fillers.filter(
      (filler) => filler.visible && filler.amount > 0
    );

    if (activeFillers.length === 0) {
      setPreviewCanvas(null);
      setPreviewKey((value) => value + 1);
      return;
    }

    let cancelled = false;
    setIsProcessing(true);

    const timer = window.setTimeout(() => {
      const result = applyFillerSimulation(source, landmarks, activeFillers);

      if (!cancelled) {
        setPreviewCanvas(result);
        setPreviewKey((value) => value + 1);
        setIsProcessing(false);
      }
    }, 40);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [fillers, landmarks, source]);

  return { previewCanvas, previewKey, isProcessing };
}
