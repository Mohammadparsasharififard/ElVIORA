"use client";

import { useEffect, useState } from "react";

export interface ReconstructionHealth {
  configured: boolean;
  healthy: boolean;
  /** True when DECA + landmarks are ready for a real fit (not just HTTP up). */
  reconstructionReady: boolean;
  decaAvailable: boolean;
  hqPipelineAvailable: boolean;
  cudaAvailable: boolean;
  landmarkOk: boolean | null;
  landmarkBackend: string | null;
  landmarkError: string | null;
  reasons: string[];
  filesPresent: Record<string, boolean>;
  loading: boolean;
}

const EMPTY_HEALTH: ReconstructionHealth = {
  configured: false,
  healthy: false,
  reconstructionReady: false,
  decaAvailable: false,
  hqPipelineAvailable: false,
  cudaAvailable: false,
  landmarkOk: null,
  landmarkBackend: null,
  landmarkError: null,
  reasons: [],
  filesPresent: {},
  loading: true
};

export function useReconstructionHealth(): ReconstructionHealth {
  const [health, setHealth] = useState<ReconstructionHealth>(EMPTY_HEALTH);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        const response = await fetch("/api/reconstruct/health", {
          method: "GET",
          cache: "no-store"
        });
        if (cancelled) {
          return;
        }

        if (!response.ok) {
          setHealth({
            ...EMPTY_HEALTH,
            configured: response.status !== 503,
            healthy: false,
            reasons: ["api_unreachable_or_unhealthy"],
            loading: false
          });
          return;
        }

        const data = (await response.json()) as {
          configured?: boolean;
          healthy?: boolean;
          reconstructionReady?: boolean;
          decaAvailable?: boolean;
          hqPipelineAvailable?: boolean;
          cudaAvailable?: boolean;
          landmarkOk?: boolean;
          landmarkBackend?: string;
          landmarkError?: string;
          reasons?: string[];
          hqReasons?: string[];
          filesPresent?: Record<string, boolean>;
        };

        const decaAvailable = data.decaAvailable ?? false;
        const landmarkOk =
          typeof data.landmarkOk === "boolean" ? data.landmarkOk : null;
        const reconstructionReady =
          data.reconstructionReady ??
          Boolean(decaAvailable && (landmarkOk ?? true));

        setHealth({
          configured: data.configured ?? true,
          healthy: data.healthy ?? response.ok,
          reconstructionReady,
          decaAvailable,
          hqPipelineAvailable: data.hqPipelineAvailable ?? false,
          cudaAvailable: data.cudaAvailable ?? false,
          landmarkOk,
          landmarkBackend: data.landmarkBackend ?? null,
          landmarkError: data.landmarkError ?? null,
          reasons: [...(data.reasons ?? []), ...(data.hqReasons ?? [])],
          filesPresent: data.filesPresent ?? {},
          loading: false
        });
      } catch {
        if (!cancelled) {
          setHealth({
            ...EMPTY_HEALTH,
            configured: false,
            healthy: false,
            reasons: ["api_unreachable"],
            loading: false
          });
        }
      }
    };

    void check();
    const id = window.setInterval(() => void check(), 15000);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  return health;
}
