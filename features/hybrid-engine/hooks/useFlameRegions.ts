"use client";

import { useEffect, useState } from "react";

import {
  getCachedRegions,
  loadFlameRegions,
  type FlameTopologyRegions
} from "@/features/hybrid-engine/procedures/flame-regions";
import { useHybridStore } from "@/store/hybrid-store";

/**
 * Loads the anatomical region masks once per session.
 *
 * Procedures need these to know which vertices belong to a lip or a malar, so
 * anything that deforms the mesh must depend on this value rather than reading
 * the module cache directly — otherwise the first edit after page load silently
 * falls back to landmark-distance guessing.
 */
export function useFlameRegions(): FlameTopologyRegions | null {
  const [regions, setRegions] = useState<FlameTopologyRegions | null>(
    getCachedRegions
  );

  useEffect(() => {
    if (regions) {
      return;
    }
    let cancelled = false;
    void loadFlameRegions().then((loaded) => {
      if (!cancelled && loaded) {
        // #region agent log
        void import("@/lib/agent-debug-log").then(({ agentDebugLog }) =>
          agentDebugLog({
            hypothesisId: "A",
            location: "useFlameRegions.ts:load",
            message: "FLAME region masks loaded",
            data: {
              hasRegions: Boolean(loaded),
              regionKeyCount: loaded ? Object.keys(loaded).length : 0
            },
            runId: "pre-fix"
          })
        );
        // #endregion
        setRegions(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [regions]);

  return regions;
}

/** True when the fitted mesh and FLAME masks can drive anatomical procedures. */
export function useAnatomyReady(): boolean {
  const mesh = useHybridStore((state) => state.reconstructedMesh);
  const regions = useFlameRegions();
  return Boolean(mesh?.sourceIndex && regions);
}
