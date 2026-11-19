"use client";

import {
  Activity,
  Box,
  Flame,
  Grid3x3,
  Maximize2,
  RotateCcw,
  ScanFace,
  Wind
} from "lucide-react";

import { loadReconstructedModel } from "@/features/hybrid-engine/adapters/load-reconstructed-model";
import { useReconstructionHealth } from "@/features/hybrid-engine/hooks/useReconstructionHealth";
import { PORTRAIT_VIEWS } from "@/features/upload/types";
import { cn } from "@/lib/cn";
import { useHybridStore, type CameraPreset } from "@/store/hybrid-store";
import { useUploadStore } from "@/store/upload-store";

const PRESET_LABELS: Record<Exclude<CameraPreset, "default">, string> = {
  front: "Front",
  left_oblique: "L. Oblique",
  right_oblique: "R. Oblique",
  left_profile: "L. Profile",
  right_profile: "R. Profile"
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
        3D Biometric FLAME
      </span>
    );
  }
  if (source === "flame_preview" || source === "procedural") {
    return (
      <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-200/90">
        3D Biometric Fit
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-medium text-primary">
      FLAME 3D Model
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
  const show3DLandmarks = useHybridStore((state) => state.show3DLandmarks);
  const showAnatomicalMuscles = useHybridStore(
    (state) => state.showAnatomicalMuscles
  );
  const showThreadCurves = useHybridStore((state) => state.showThreadCurves);
  const showHeatmap = useHybridStore((state) => state.showHeatmap);
  const toggle3DLandmarks = useHybridStore((state) => state.toggle3DLandmarks);
  const toggleAnatomicalMuscles = useHybridStore(
    (state) => state.toggleAnatomicalMuscles
  );
  const toggleThreadCurves = useHybridStore(
    (state) => state.toggleThreadCurves
  );
  const toggleHeatmap = useHybridStore((state) => state.toggleHeatmap);
  const toggleWireframe = useHybridStore((state) => state.toggleWireframe);
  const toggleProjection = useHybridStore((state) => state.toggleProjection);
  const toggleHdri = useHybridStore((state) => state.toggleHdri);
  const resetCamera = useHybridStore((state) => state.resetCamera);
  const setCameraPreset = useHybridStore((state) => state.setCameraPreset);
  const captureSet = useUploadStore((state) => state.captureSet);
  const orbitVideo = useUploadStore((state) => state.orbitVideo);
  const health = useReconstructionHealth();

  const capturedCount = PORTRAIT_VIEWS.filter((view) => captureSet[view]).length;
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
          {!reconstructedMesh && (
            <button
              type="button"
              title="Load reconstructed 3D model"
              onClick={() => void loadReconstructedModel()}
              className="flex shrink-0 items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/30"
            >
              <Box className="h-3 w-3" />
              Load 3D Model
            </button>
          )}
          <span className="truncate text-[11px] text-muted-foreground">
            {vertLabel} · source={sourceLabel}
            {orbitVideo ? " · orbit video" : ` · ${capturedCount}/3 views`}
            {!health.loading && (
              <>
                {" "}
                · Engine: {health.decaAvailable ? "DECA Server" : "Client Biometric FLAME"}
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
          <div className="mx-1 h-3.5 w-px bg-border/60" />
          <button
            type="button"
            title="Toggle 3D Landmarks"
            onClick={toggle3DLandmarks}
            className={cn(
              "flex items-center gap-1 rounded px-2 py-1 text-[10px] transition-colors hover:bg-panel-elevated",
              show3DLandmarks ? "bg-primary/15 text-primary font-medium" : "text-muted-foreground"
            )}
          >
            <ScanFace className="h-3 w-3" />
            Landmarks
          </button>
          <button
            type="button"
            title="Toggle Facial Muscle Anatomy"
            onClick={toggleAnatomicalMuscles}
            className={cn(
              "flex items-center gap-1 rounded px-2 py-1 text-[10px] transition-colors hover:bg-panel-elevated",
              showAnatomicalMuscles ? "bg-primary/15 text-primary font-medium" : "text-muted-foreground"
            )}
          >
            <Activity className="h-3 w-3" />
            Muscles
          </button>
          <button
            type="button"
            title="Toggle 3D Thread Trajectories"
            onClick={toggleThreadCurves}
            className={cn(
              "flex items-center gap-1 rounded px-2 py-1 text-[10px] transition-colors hover:bg-panel-elevated",
              showThreadCurves ? "bg-primary/15 text-primary font-medium" : "text-muted-foreground"
            )}
          >
            <Wind className="h-3 w-3" />
            Threads
          </button>
          <button
            type="button"
            title="Toggle Displacement Heatmap"
            onClick={toggleHeatmap}
            className={cn(
              "flex items-center gap-1 rounded px-2 py-1 text-[10px] transition-colors hover:bg-panel-elevated",
              showHeatmap ? "bg-primary/15 text-primary font-medium" : "text-muted-foreground"
            )}
          >
            <Flame className="h-3 w-3" />
            Heatmap
          </button>
          <div className="mx-1 h-3.5 w-px bg-border/60" />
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
      {!health.loading && !health.reconstructionReady && health.reasons.length > 0 && (
        <p className="border-t border-border/40 px-3 py-1 text-[10px] text-muted-foreground">
          3D engine status: {formatReasons(health.reasons)}
        </p>
      )}
      {!health.loading &&
        health.reconstructionReady &&
        !reconstructionWarning && (
          <p className="border-t border-border/40 px-3 py-1 text-[10px] text-muted-foreground">
            {reconstructionSource
              ? "3D Biometric FLAME Engine Active · Multi-view calibrated"
              : "Upload a clear front photo (or orbit video) to build the face model."}
          </p>
        )}
    </div>
  );
}
