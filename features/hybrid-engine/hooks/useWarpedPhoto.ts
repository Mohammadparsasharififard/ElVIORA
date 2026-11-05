"use client";

import { useEffect, useRef, useState } from "react";

import type { FaceMeshData } from "@/features/hybrid-engine/core/types";
import {
  createPhotoWarpRenderer,
  type PhotoWarpRenderer
} from "@/features/hybrid-engine/procedures/photo-warp";
import { useHybridStore } from "@/store/hybrid-store";

import { useDeformedMesh } from "./useDeformedMesh";

export interface WarpedPhotoResult {
  /** The patient's photo as reconstructed, before any procedure. */
  beforeUrl: string | null;
  /** The same photo warped by the current 3D edit, or null when nothing moved. */
  afterUrl: string | null;
  available: boolean;
  rendering: boolean;
}

const EMPTY: WarpedPhotoResult = {
  beforeUrl: null,
  afterUrl: null,
  available: false,
  rendering: false
};

function toDataUrl(source: unknown): string | null {
  if (typeof source === "string") {
    return source;
  }
  if (
    typeof HTMLImageElement !== "undefined" &&
    source instanceof HTMLImageElement
  ) {
    return source.src;
  }
  if (
    typeof HTMLCanvasElement !== "undefined" &&
    source instanceof HTMLCanvasElement
  ) {
    return source.toDataURL("image/jpeg", 0.92);
  }
  return null;
}

/**
 * The photoreal deliverable: the patient's own photograph, warped by the
 * anatomical edit made on the fitted mesh.
 *
 * Rendering is debounced because dragging a slider would otherwise re-warp a
 * multi-megapixel image on every frame.
 */
export function useWarpedPhoto(debounceMs = 120): WarpedPhotoResult {
  const baseMesh = useHybridStore((state) => state.reconstructedMesh);
  const deformedMesh = useDeformedMesh();

  const rendererRef = useRef<PhotoWarpRenderer | null>(null);
  const afterUrlRef = useRef<string | null>(null);
  const [result, setResult] = useState<WarpedPhotoResult>(EMPTY);

  const heroPhoto = baseMesh?.heroPhoto;
  const heroCamera = baseMesh?.heroCamera;
  const available = Boolean(heroPhoto && heroCamera);

  useEffect(() => {
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!available || !baseMesh || !deformedMesh) {
      setResult(EMPTY);
      return;
    }

    const beforeUrl = toDataUrl(heroPhoto);

    if (deformedMesh === baseMesh) {
      setResult({ beforeUrl, afterUrl: null, available: true, rendering: false });
      return;
    }

    setResult((previous) => ({ ...previous, beforeUrl, available: true, rendering: true }));

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        if (!rendererRef.current) {
          rendererRef.current = await createPhotoWarpRenderer();
        }
        if (cancelled) {
          return;
        }

        const canvas = rendererRef.current.render({
          photo: heroPhoto!,
          camera: heroCamera!,
          baseMesh: baseMesh as FaceMeshData,
          deformedMesh
        });

        if (cancelled) {
          return;
        }

        const afterUrl = canvas ? canvas.toDataURL("image/jpeg", 0.92) : null;
        afterUrlRef.current = afterUrl;
        setResult({ beforeUrl, afterUrl, available: true, rendering: false });
      } catch {
        if (!cancelled) {
          setResult({ beforeUrl, afterUrl: null, available: true, rendering: false });
        }
      }
    }, debounceMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [available, baseMesh, debounceMs, deformedMesh, heroCamera, heroPhoto]);

  return result;
}
