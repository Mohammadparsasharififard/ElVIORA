"use client";

import { Grid3x3, Maximize2, RotateCcw } from "lucide-react";

import { useReconstructionHealth } from "@/features/hybrid-engine/hooks/useReconstructionHealth";
import { PORTRAIT_VIEWS } from "@/features/upload/types";
import { cn } from "@/lib/cn";
import { useHybridStore, type CameraPreset } from "@/store/hybrid-store";
import { useUploadStore } from "@/store/upload-store";

const PRESET_LABELS: Record<Exclude<CameraPreset, "default">, string> = {
  front: "Front",
  left_profile: "Left",
  right_profile: "Right"
};

function formatReasons(reasons: string[]): string {
  if (!reasons.length) {
    return "";
  }
  return reasons.slice(0, 4).join(", ");
}

function SourceBadge({
  source
}: {
  source: string | null;
}) {
  if (source === "photogrammetry") {
    return (
      <span className="shrink-0 rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-medium text-primary">
        HQ photogrammetry
      </span>
    );
  }
  if (source === "flame_multiview") {
    return (
      <span className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
        Multi-view fit
      </span>
    );
  }
  if (source === "flame_preview") {
    return (
      <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-200/90">
        Single-view preview
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-200">
      Placeholder mesh
    </span>
  );
}

export function Viewport3DControls() {
  const wireframe = useHybridStore((state) => state.wireframe);
  const projection = useHybridStore((state) => state.projection);
  const hdriEnabled = useHybridStore((state) => state.hdriEnabled);
  const reconstructionSource = useHybridStore(
    (state) => state.reconstructionSource
  );
  const reconstructionVertexCount = useHybridStore(
    (state) => state.reconstructionVertexCount
  );
  const reconstructionWarning = useHybridStore(
    (state) => state.reconstructionWarning
  );
  const reconstructionProgress = useHybridStore(
    (state) => state.reconstructionProgress
  );
  const reconstructionStage = useHybridStore(
    (state) => state.reconstructionStage
  );
  const reconstructedMesh = useHybridStore((state) => state.reconstructedMesh);
  const toggleWireframe = useHybridStore((state) => state.toggleWireframe);
  const toggleProjection = useHybridStore((state) => state.toggleProjection);
  const toggleHdri = useHybridStore((state) => state.toggleHdri);
  const resetCamera = useHybridStore((state) => state.resetCamera);
  const setCameraPreset = useHybridStore((state) => state.setCameraPreset);
  const captureSet = useUploadStore((state) => state.captureSet);
  const orbitVideo = useUploadStore((state) => state.orbitVideo);
  const health = useReconstructionHealth();

  const capturedCount = PORTRAIT_VIEWS.filter((view) => captureSet[view]).length;
  const isPreviewMesh =
    reconstructionSource === "procedural" || reconstructionSource === null;
  const vertLabel = reconstructionVertexCount
    ? `${Math.round(reconstructionVertexCount).toLocaleString()} verts`
    : "No mesh";
  const sourceLabel = reconstructionSource ?? "none";
  // Keep the bar up until mesh apply clears progress (null) or stage fails.
  const showProgress =
    reconstructionProgress !== null &&
    reconstructionStage !== "failed" &&
    (reconstructionProgress < 1 || reconstructedMesh == null);

  return (
    <div className="flex min-h-8 shrink-0 flex-col border-b border-border/60 bg-panel/80">
      <div className="flex h-8 items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <SourceBadge source={reconstructionSource} />
          <span className="truncate text-[11px] text-muted-foreground">
            {vertLabel} · source={sourceLabel}
            {orbitVideo ? " · orbit video" : ` · ${capturedCount}/3 views`}
            {!health.loading && (
              <>
                {" "}
                · API {health.healthy ? "up" : "down"} · ready{" "}
                {health.reconstructionReady ? "yes" : "no"} · DECA{" "}
                {health.decaAvailable ? "on" : "off"}
              </>
            )}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {(Object.keys(PRESET_LABELS) as Array<
            Exclude<CameraPreset, "default">
          >).map((preset) => (
            <button
              key={preset}
              type="button"
              title={`${PRESET_LABELS[preset]} view`}
              onClick={() => setCameraPreset(preset)}
              className="rounded px-2 py-1 text-[10px] text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
            >
              {PRESET_LABELS[preset]}
            </button>
          ))}
          <button
            type="button"
            title="Toggle wireframe"
            onClick={toggleWireframe}
            className={cn(
              "rounded p-1 transition-colors hover:bg-panel-elevated",
              wireframe ? "text-primary" : "text-muted-foreground"
            )}
          >
            <Grid3x3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Toggle projection"
            onClick={toggleProjection}
            className="rounded px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
          >
            {projection === "perspective" ? "Perspective" : "Orthographic"}
          </button>
          <button
            type="button"
            title="Toggle studio lighting"
            onClick={toggleHdri}
            className={cn(
              "rounded px-2 py-1 text-[11px] transition-colors hover:bg-panel-elevated",
              hdriEnabled ? "text-primary" : "text-muted-foreground"
            )}
          >
            Studio
          </button>
          <button
            type="button"
            title="Reset camera"
            onClick={resetCamera}
            className="rounded p-1 text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Fit view"
            onClick={resetCamera}
            className="rounded p-1 text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {showProgress && (
        <div className="border-t border-border/40 px-3 py-1.5">
          <div className="mb-1 flex justify-between text-[10px] text-muted-foreground">
            <span>{reconstructionStage ?? "reconstructing"}</span>
            <span>{Math.round((reconstructionProgress ?? 0) * 100)}%</span>
          </div>
          <div className="h-1 overflow-hidden rounded bg-panel-elevated">
            <div
              className="h-full bg-primary/80 transition-all"
              style={{ width: `${Math.round((reconstructionProgress ?? 0) * 100)}%` }}
            />
          </div>
        </div>
      )}
      {reconstructionWarning && (
        <p className="border-t border-amber-500/20 bg-amber-500/10 px-3 py-1 text-[10px] text-amber-200">
          {reconstructionWarning}
        </p>
      )}
      {!health.loading && !health.reconstructionReady && (
        <p className="border-t border-border/40 px-3 py-1 text-[10px] text-muted-foreground">
          3D engine not ready yet
          {health.reasons.length
            ? ` · ${formatReasons(health.reasons)}`
            : ". Keep RUN ElVIORA.cmd open; first start can take a minute."}
        </p>
      )}
      {!health.loading &&
        health.reconstructionReady &&
        isPreviewMesh &&
        !reconstructionWarning && (
          <p className="border-t border-border/40 px-3 py-1 text-[10px] text-muted-foreground">
            Upload a clear front photo (or orbit video) to build the face model.
          </p>
        )}
    </div>
  );
}
