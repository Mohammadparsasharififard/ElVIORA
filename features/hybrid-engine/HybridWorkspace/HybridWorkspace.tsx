"use client";

import { useEffect, useMemo } from "react";

import { BottomBar } from "@/features/editor/BottomBar";
import { Canvas } from "@/features/editor/Canvas";
import { RightSidebar } from "@/features/editor/RightSidebar";
import { Sidebar } from "@/features/editor/Sidebar";
import { Toolbar } from "@/features/editor/Toolbar";
import { TopBar } from "@/features/editor/TopBar";
import { CameraCaptureDialog } from "@/features/upload/CameraCaptureDialog";
import { GuidedCaptureWizard } from "@/features/upload/GuidedCaptureWizard";
import { OrbitVideoCapture } from "@/features/upload/OrbitVideoCapture";
import { UploadDropZone } from "@/features/upload/UploadDropZone";
import { UploadOverlay } from "@/features/upload/UploadOverlay";
import { PORTRAIT_VIEWS } from "@/features/upload/types";
import { cn } from "@/lib/cn";
import { useAnalysisStore } from "@/store/analysis-store";
import { useBotoxStore } from "@/store/botox-store";
import { useFillersStore } from "@/store/fillers-store";
import { useHybridStore } from "@/store/hybrid-store";
import { useThreadLiftStore } from "@/store/threadlift-store";
import { useUploadStore } from "@/store/upload-store";

import { BeforeAfterPanel } from "../BeforeAfter/BeforeAfterPanel";
import type { WorkspaceMode } from "../core/types";
import { useDeformedMesh } from "../hooks/useDeformedMesh";
import { useFaceReconstruction } from "../hooks/useFaceReconstruction";
import { useFlameRegions } from "../hooks/useFlameRegions";
import { useLandmarkSync } from "../hooks/useLandmarkSync";
import { usePortraitAnalysis } from "../hooks/usePortraitAnalysis";
import { useSelectedRegionHighlight } from "../hooks/useSelectedRegionHighlight";
import { ThreeViewport } from "../Renderer3D/ThreeViewport";
import { Viewport3DControls } from "../Renderer3D/Viewport3DControls";
import { ViewportErrorBoundary } from "../Renderer3D/ViewportErrorBoundary";

const WORKSPACE_MODES: Array<{ id: WorkspaceMode; label: string }> = [
  { id: "2d", label: "2D Consultation" },
  { id: "3d", label: "3D Planning" },
  { id: "photo", label: "Photo Result" }
];

function ModeToggle() {
  const mode = useHybridStore((state) => state.mode);
  const setMode = useHybridStore((state) => state.setMode);

  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border/60 bg-panel/90 px-3 backdrop-blur-sm">
      {WORKSPACE_MODES.map((entry) => (
        <button
          key={entry.id}
          type="button"
          onClick={() => setMode(entry.id)}
          className={cn(
            "rounded-md px-3 py-1 text-xs font-medium transition-all duration-300",
            mode === entry.id
              ? "bg-primary/15 text-primary shadow-[inset_0_0_0_1px_rgba(197,165,114,0.35)]"
              : "text-muted-foreground hover:bg-panel-elevated hover:text-foreground"
          )}
        >
          {entry.label}
        </button>
      ))}
      <p className="ml-auto text-[10px] text-muted-foreground">
        Visual simulation only — not a clinical outcome guarantee
      </p>
    </div>
  );
}

function Viewport3DPanel() {
  const wireframe = useHybridStore((state) => state.wireframe);
  const projection = useHybridStore((state) => state.projection);
  const hdriEnabled = useHybridStore((state) => state.hdriEnabled);
  const cameraResetToken = useHybridStore((state) => state.cameraResetToken);
  const cameraPreset = useHybridStore((state) => state.cameraPreset);
  const cameraPresetToken = useHybridStore((state) => state.cameraPresetToken);
  const reconstructionStage = useHybridStore((state) => state.reconstructionStage);
  const reconstructionProgress = useHybridStore(
    (state) => state.reconstructionProgress
  );
  const reconstructionWarning = useHybridStore(
    (state) => state.reconstructionWarning
  );
  const reconstructionVertexCount = useHybridStore(
    (state) => state.reconstructionVertexCount
  );
  const show3DLandmarks = useHybridStore((state) => state.show3DLandmarks);
  const showAnatomicalMuscles = useHybridStore(
    (state) => state.showAnatomicalMuscles
  );
  const showThreadCurves = useHybridStore((state) => state.showThreadCurves);
  const showHeatmap = useHybridStore((state) => state.showHeatmap);
  const setSelected3DRegion = useHybridStore((state) => state.setSelected3DRegion);
  const face = useAnalysisStore((state) => state.face);
  const threads = useThreadLiftStore((state) => state.threads);
  const threadVectors = useMemo(
    () => threads.filter((t) => t.visible).map((t) => t.vector),
    [threads]
  );
  const displayMesh = useDeformedMesh();
  // Preload anatomical masks as soon as the 3D workspace mounts so the first
  // filler edit is calibrated instead of falling back to landmark guessing.
  useFlameRegions();
  const reconstructedMesh = useHybridStore((state) => state.reconstructedMesh);
  const regionHighlight = useSelectedRegionHighlight();
  const portrait = useUploadStore((state) => state.portrait);
  const captureSet = useUploadStore((state) => state.captureSet);
  const orbitVideo = useUploadStore((state) => state.orbitVideo);
  const fillers = useFillersStore((state) => state.fillers);
  const botoxProcedures = useBotoxStore((state) => state.procedures);

  // #region agent log
  useEffect(() => {
    const activeFillers = fillers.filter((f) => f.visible && f.amount > 0);
    let maxDelta = 0;
    if (displayMesh && reconstructedMesh) {
      const n = Math.min(
        displayMesh.vertices.length,
        reconstructedMesh.vertices.length
      );
      for (let i = 0; i < n; i += 1) {
        const d = Math.abs(
          displayMesh.vertices[i] - reconstructedMesh.vertices[i]
        );
        if (d > maxDelta) maxDelta = d;
      }
    }
    void import("@/lib/agent-debug-log").then(({ agentDebugLog }) =>
      agentDebugLog({
        hypothesisId: "B",
        location: "HybridWorkspace.tsx:effect",
        message: "viewport mesh vs base + active fillers",
        data: {
          hasDisplay: Boolean(displayMesh),
          hasBase: Boolean(reconstructedMesh),
          sameObjectRef: displayMesh === reconstructedMesh,
          activeFillerCount: activeFillers.length,
          activeFillers: activeFillers.map((f) => `${f.regionId}:${f.amount}`),
          maxDeltaVsBase: Number(maxDelta.toFixed(6)),
          hasSourceIndex: Boolean(reconstructedMesh?.sourceIndex),
          mmPerUnit: reconstructedMesh?.mmPerUnit ?? null,
          vertCount: displayMesh ? displayMesh.vertices.length / 3 : 0,
          hasTexture: Boolean(displayMesh?.texture)
        },
        runId: "pre-fix"
      })
    );
  }, [displayMesh, reconstructedMesh, fillers]);
  // #endregion
  const capturedCount = PORTRAIT_VIEWS.filter((view) => captureSet[view]).length;
  const reconstructionFailed = reconstructionStage === "failed";
  const isBuilding3d =
    !reconstructionFailed &&
    reconstructionProgress !== null &&
    (displayMesh == null || reconstructionProgress < 1);
  const hasMeshStats =
    reconstructionVertexCount !== null && reconstructionVertexCount > 0;
  const viewportMismatch =
    !reconstructionFailed && hasMeshStats && !displayMesh;

  return (
    <main
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas"
      aria-label="3D planning viewport"
    >
      <Viewport3DControls />
      {portrait && !isBuilding3d && (
        <div className="shrink-0 border-b border-border/50 bg-panel/70 px-2 py-1">
          <OrbitVideoCapture compact />
        </div>
      )}
      <UploadDropZone className="relative min-h-0 flex-1">
        <div className="h-full min-h-[400px] w-full animate-elv-soft-in">
          <ViewportErrorBoundary>
            <ThreeViewport
              mesh={displayMesh}
              baseMesh={reconstructedMesh}
              landmarks={face?.landmarks ?? null}
              threads={threadVectors}
              regionHighlight={regionHighlight}
              wireframe={wireframe}
              projection={projection}
              hdriEnabled={hdriEnabled}
              show3DLandmarks={show3DLandmarks}
              showAnatomicalMuscles={showAnatomicalMuscles}
              showThreadCurves={showThreadCurves}
              showHeatmap={showHeatmap}
              cameraResetToken={cameraResetToken}
              cameraPreset={cameraPreset}
              cameraPresetToken={cameraPresetToken}
              onRegionSelect={(regionId) => setSelected3DRegion(regionId)}
              className="h-full w-full"
            />
          </ViewportErrorBoundary>
        </div>
        {!portrait && <UploadOverlay />}
        {portrait && !displayMesh && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
            <p
              className={
                reconstructionFailed || viewportMismatch
                  ? "max-w-lg animate-elv-fade-up rounded-md border border-red-500/40 bg-red-950/80 px-3 py-2 text-xs text-red-100"
                  : "animate-elv-fade-up rounded-md border border-border/60 bg-panel/90 px-3 py-2 text-xs text-muted-foreground"
              }
            >
              {reconstructionFailed
                ? reconstructionWarning ||
                  "3D reconstruction failed — no face mesh was produced. Check Diagnostics and DECA/API status."
                : viewportMismatch
                  ? `Mesh data is loaded (${reconstructionVertexCount?.toLocaleString()} verts) but the 3D viewport did not display it. Try refreshing or check WebGL.`
                  : "Building your facial head model… status also appears in Viewport controls and Diagnostics."}
            </p>
          </div>
        )}
        {portrait &&
          displayMesh &&
          !isBuilding3d &&
          fillers.length === 0 &&
          botoxProcedures.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
            <p className="animate-elv-fade-up rounded-md border border-primary/25 bg-panel/90 px-3 py-1.5 text-[11px] text-muted-foreground">
              3D ready — open Procedures to add fillers or botox
            </p>
          </div>
        )}
        {portrait && !orbitVideo && !isBuilding3d && capturedCount < 3 && (
          <div className="pointer-events-none absolute left-4 top-4 z-10">
            <p className="rounded-md border border-border/60 bg-panel/90 px-3 py-1.5 text-[11px] text-muted-foreground">
              Tip: record a slow orbit past the ears so temples constrain the fit
            </p>
          </div>
        )}
      </UploadDropZone>
      <CameraCaptureDialog />
      <GuidedCaptureWizard />
    </main>
  );
}

export function HybridWorkspace() {
  usePortraitAnalysis();
  useFaceReconstruction();
  useLandmarkSync();

  const mode = useHybridStore((state) => state.mode);

  // #region agent log
  useEffect(() => {
    void import("@/lib/agent-debug-log").then(({ agentDebugLog }) => {
      agentDebugLog({
        hypothesisId: "Z",
        location: "HybridWorkspace.tsx:mount",
        message: "workspace mounted — debug client live",
        runId: "post-fix",
        data: {
          build: "pm-v2-basic-20260807",
          mode: useHybridStore.getState().mode,
          hasPortrait: Boolean(useUploadStore.getState().portrait),
          hasOrbit: Boolean(useUploadStore.getState().orbitVideo),
          hasMesh: Boolean(useHybridStore.getState().reconstructedMesh),
          source: useHybridStore.getState().reconstructionSource,
          verts: useHybridStore.getState().reconstructionVertexCount
        }
      });
    });
  }, []);
  // #endregion

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <TopBar />
      <ModeToggle />
      <div className="flex min-h-0 flex-1">
        <Toolbar />
        <Sidebar />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {mode === "3d" && <Viewport3DPanel />}
          {mode === "photo" && <BeforeAfterPanel />}
          {mode === "2d" && <Canvas />}
        </div>
        <RightSidebar />
      </div>
      <BottomBar />
    </div>
  );
}
