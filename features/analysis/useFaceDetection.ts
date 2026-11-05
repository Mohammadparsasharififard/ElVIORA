"use client";

import { useEffect } from "react";

import type { PortraitImage } from "@/features/upload/types";
import { useAnalysisStore } from "@/store/analysis-store";

export function useFaceDetection(
  portrait: PortraitImage | null,
  portraitImage: HTMLImageElement | null
) {
  const detectFace = useAnalysisStore((state) => state.detectFace);
  const clearAnalysis = useAnalysisStore((state) => state.clearAnalysis);

  useEffect(() => {
    if (!portrait || !portraitImage) {
      clearAnalysis();
      return;
    }

    void detectFace(portraitImage);
  }, [clearAnalysis, detectFace, portrait, portraitImage]);
}
