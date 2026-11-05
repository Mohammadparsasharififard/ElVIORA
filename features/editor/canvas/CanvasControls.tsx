"use client";

import {
  Crosshair,
  Grid3x3,
  ImageIcon,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  ScanFace
} from "lucide-react";

import {
  formatRotation,
  formatZoom
} from "@/features/editor/canvas/canvas-utils";
import { formatFileSize } from "@/features/upload/image-layout";
import {
  PORTRAIT_VIEW_LABELS,
  PORTRAIT_VIEWS,
  type PortraitView
} from "@/features/upload/types";
import { cn } from "@/lib/cn";
import { useAnalysisStore } from "@/store/analysis-store";
import { useCanvasStore } from "@/store/canvas-store";
import { useUploadStore } from "@/store/upload-store";
import { useWorkspaceStore } from "@/store/workspace-store";

export function CanvasControls() {
  const activeTool = useWorkspaceStore((state) => state.activeTool);
  const viewport = useCanvasStore((state) => state.viewport);
  const showGuides = useCanvasStore((state) => state.showGuides);
  const selection = useCanvasStore((state) => state.selection);
  const zoomBy = useCanvasStore((state) => state.zoomBy);
  const rotateBy = useCanvasStore((state) => state.rotateBy);
  const resetViewport = useCanvasStore((state) => state.resetViewport);
  const fitToScreen = useCanvasStore((state) => state.fitToScreen);
  const toggleGuides = useCanvasStore((state) => state.toggleGuides);
  const portrait = useUploadStore((state) => state.portrait);
  const captureSet = useUploadStore((state) => state.captureSet);
  const clearPortrait = useUploadStore((state) => state.clearPortrait);
  const face = useAnalysisStore((state) => state.face);
  const analysisView = useAnalysisStore((state) => state.analysisView);
  const setAnalysisView = useAnalysisStore((state) => state.setAnalysisView);
  const analysisStatus = useAnalysisStore((state) => state.status);
  const analysisError = useAnalysisStore((state) => state.error);
  const isDetecting =
    analysisStatus === "loading" || analysisStatus === "detecting";

  const activePortrait = captureSet[analysisView] ?? portrait;

  return (
    <div className="flex h-8 shrink-0 items-center justify-between border-b border-border/60 bg-panel/80 px-3">
      <div className="flex items-center gap-3">
        <span className="text-[11px] text-muted-foreground">
          Canvas · {activeTool.charAt(0).toUpperCase() + activeTool.slice(1)} tool
        </span>
        <div className="flex items-center gap-0.5 rounded-md border border-border/60 p-0.5">
          {PORTRAIT_VIEWS.map((view: PortraitView) => {
            const has = Boolean(captureSet[view]);
            return (
              <button
                key={view}
                type="button"
                title={
                  has
                    ? PORTRAIT_VIEW_LABELS[view]
                    : `${PORTRAIT_VIEW_LABELS[view]} (capture still)`
                }
                disabled={!has && view !== "front"}
                onClick={() => setAnalysisView(view)}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] transition-colors",
                  analysisView === view
                    ? "bg-primary/20 text-primary"
                    : has
                      ? "text-muted-foreground hover:text-foreground"
                      : "cursor-not-allowed text-muted-foreground/40"
                )}
              >
                {view === "front"
                  ? "Front"
                  : view === "left_profile"
                    ? "L profile"
                    : "R profile"}
              </button>
            );
          })}
        </div>
        {activePortrait && (
          <span className="hidden items-center gap-1 text-[11px] text-muted-foreground sm:flex">
            <ImageIcon className="h-3 w-3" />
            {activePortrait.width}×{activePortrait.height} ·{" "}
            {formatFileSize(activePortrait.compressedSize)}
          </span>
        )}
        {isDetecting && (
          <span className="flex items-center gap-1 text-[11px] text-primary">
            <Loader2 className="h-3 w-3 animate-spin" />
            Detecting face...
          </span>
        )}
        {face && !isDetecting && (
          <span className="hidden items-center gap-1 text-[11px] text-emerald-400 sm:flex">
            <ScanFace className="h-3 w-3" />
            {face.landmarks.length} landmarks
          </span>
        )}
        {analysisError && (
          <span className="max-w-[180px] truncate text-[11px] text-red-300">
            {analysisError}
          </span>
        )}
        {selection && (
          <span className="flex items-center gap-1 text-[11px] text-primary">
            <Crosshair className="h-3 w-3" />
            {Math.round(selection.width)} × {Math.round(selection.height)}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          title="Toggle guides"
          onClick={toggleGuides}
          className={`rounded p-1 transition-colors hover:bg-panel-elevated ${
            showGuides ? "text-primary" : "text-muted-foreground"
          }`}
        >
          <Grid3x3 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title="Rotate counter-clockwise"
          onClick={() => rotateBy(-15)}
          className="rounded p-1 text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <span className="min-w-[36px] text-center text-[11px] text-muted-foreground">
          {formatRotation(viewport.rotation)}
        </span>

        <button
          type="button"
          title="Rotate clockwise"
          onClick={() => rotateBy(15)}
          className="rounded p-1 text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>

        <div className="mx-1 h-4 w-px bg-border" />

        <button
          type="button"
          title="Zoom out"
          onClick={() => zoomBy(1 / 1.12)}
          className="rounded p-1 text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <span className="min-w-[40px] text-center text-[11px] text-muted-foreground">
          {formatZoom(viewport.scale)}
        </span>

        <button
          type="button"
          title="Zoom in"
          onClick={() => zoomBy(1.12)}
          className="rounded p-1 text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title="Fit to screen"
          onClick={fitToScreen}
          className="rounded p-1 text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title="Reset view"
          onClick={resetViewport}
          className="rounded p-1 text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        {portrait && (
          <button
            type="button"
            title="Clear portrait"
            onClick={clearPortrait}
            className="ml-1 rounded px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
