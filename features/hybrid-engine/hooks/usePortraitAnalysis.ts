"use client";

import { useEffect, useState } from "react";

import { useFaceDetection } from "@/features/analysis/useFaceDetection";
import { loadImageElement } from "@/features/upload/validation";
import {
  PORTRAIT_VIEWS,
  type PortraitView
} from "@/features/upload/types";
import { useAnalysisStore } from "@/store/analysis-store";
import { useUploadStore } from "@/store/upload-store";

export function usePortraitAnalysis() {
  const captureSet = useUploadStore((state) => state.captureSet);
  const portrait = useUploadStore((state) => state.portrait);
  const detectFace = useAnalysisStore((state) => state.detectFace);
  const [portraitImage, setPortraitImage] = useState<HTMLImageElement | null>(
    null
  );

  useEffect(() => {
    if (!portrait?.url) {
      setPortraitImage(null);
      return;
    }

    let cancelled = false;

    void loadImageElement(portrait.url).then((image) => {
      if (!cancelled) {
        setPortraitImage(image);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [portrait]);

  useFaceDetection(portrait, portraitImage);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      for (const view of PORTRAIT_VIEWS) {
        if (view === "front") {
          continue;
        }

        const item = captureSet[view];
        if (!item?.url) {
          continue;
        }

        const image = await loadImageElement(item.url);
        if (cancelled) {
          return;
        }

        await detectFace(image, view);
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [captureSet, detectFace]);

  return portraitImage;
}

export function useCaptureViewImage(view: PortraitView) {
  const captureSet = useUploadStore((state) => state.captureSet);
  const item = captureSet[view];
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!item?.url) {
      setImage(null);
      return;
    }

    let cancelled = false;

    void loadImageElement(item.url).then((loaded) => {
      if (!cancelled) {
        setImage(loaded);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [item?.url]);

  return image;
}
