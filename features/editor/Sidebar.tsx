"use client";

import { Layers3, Sparkles, Syringe, Wind } from "lucide-react";

import { useAnatomyReady } from "@/features/hybrid-engine/hooks/useFlameRegions";
import { FILLER_REGION_LIST } from "@/features/procedures/fillers/regions";
import type { FillerRegionId } from "@/features/procedures/fillers/types";
import { cn } from "@/lib/cn";
import { useAnalysisStore } from "@/store/analysis-store";
import { BOTOX_REGION_LIST, useBotoxStore } from "@/store/botox-store";
import type { BotoxRegionId } from "@/store/botox-store";
import { useFillersStore } from "@/store/fillers-store";
import { useHybridStore } from "@/store/hybrid-store";
import { useThreadLiftStore } from "@/store/threadlift-store";
import type { ThreadLiftRegionId } from "@/store/threadlift-store";
import { useUploadStore } from "@/store/upload-store";
import { useWorkspaceStore } from "@/store/workspace-store";

import { Panel } from "./components/Panel";
import { PatientAnatomyPanel } from "./PatientAnatomyPanel";

export function Sidebar() {
  const sidebarSection = useWorkspaceStore((state) => state.sidebarSection);
  const setSidebarSection = useWorkspaceStore((state) => state.setSidebarSection);
  const addFiller = useFillersStore((state) => state.addFiller);
  const fillers = useFillersStore((state) => state.fillers);
  const addThread = useThreadLiftStore((state) => state.addThread);
  const threads = useThreadLiftStore((state) => state.threads);
  const addBotox = useBotoxStore((state) => state.addBotox);
  const botoxProcedures = useBotoxStore((state) => state.procedures);
  const portrait = useUploadStore((state) => state.portrait);
  const face = useAnalysisStore((state) => state.face);
  const analysisStatus = useAnalysisStore((state) => state.status);
  const reconstructedMesh = useHybridStore((state) => state.reconstructedMesh);
  const anatomyReady = useAnatomyReady();

  const faceReady = Boolean(portrait && face);
  const proceduresReady = faceReady && anatomyReady;
  const isDetecting =
    analysisStatus === "loading" || analysisStatus === "detecting";
  const preparingAnatomy =
    faceReady && !isDetecting && Boolean(reconstructedMesh) && !anatomyReady;

  const handleAddFiller = (regionId: FillerRegionId) => {
    if (!proceduresReady) {
      return;
    }

    addFiller(regionId);
  };

  const handleAddThread = (regionId: ThreadLiftRegionId) => {
    if (!proceduresReady) {
      return;
    }

    addThread(regionId);
  };

  const handleAddBotox = (regionId: BotoxRegionId) => {
    if (!proceduresReady) {
      return;
    }

    addBotox(regionId);
  };

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-panel">
      <div className="flex h-9 shrink-0 border-b border-border">
        <button
          type="button"
          onClick={() => setSidebarSection("patient")}
          className={cn(
            "flex-1 text-[10px] font-medium uppercase tracking-wider transition-colors",
            sidebarSection === "patient"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Patient
        </button>
        <button
          type="button"
          onClick={() => setSidebarSection("procedures")}
          className={cn(
            "flex-1 text-[10px] font-medium uppercase tracking-wider transition-colors",
            sidebarSection === "procedures"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Procedures
        </button>
        <button
          type="button"
          onClick={() => setSidebarSection("history")}
          className={cn(
            "flex-1 text-[10px] font-medium uppercase tracking-wider transition-colors",
            sidebarSection === "history"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          History
        </button>
      </div>

      {sidebarSection === "patient" ? (
        <Panel title="Patient & Anatomy" className="flex-1 border-0">
          <PatientAnatomyPanel />
        </Panel>
      ) : sidebarSection === "procedures" ? (
        <Panel title="Procedure Library" className="flex-1 border-0">
          <div className="space-y-3 overflow-y-auto p-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Choose a treatment region. Amount and intensity update the 3D mesh
              and Photo Result instantly. Visual estimates only.
            </p>

            {!portrait && (
              <p className="rounded-lg border border-border/70 bg-panel-elevated/40 px-3 py-2 text-xs text-muted-foreground">
                Upload a portrait to enable filler simulations.
              </p>
            )}

            {portrait && isDetecting && (
              <p className="rounded-lg border border-border/70 bg-panel-elevated/40 px-3 py-2 text-xs text-muted-foreground">
                Waiting for face detection before applying fillers...
              </p>
            )}

            {preparingAnatomy && (
              <p className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground">
                Preparing anatomy… procedures unlock when the 3D fit is ready.
              </p>
            )}

            {faceReady && !reconstructedMesh && !isDetecting && (
              <p className="rounded-lg border border-border/70 bg-panel-elevated/40 px-3 py-2 text-xs text-muted-foreground">
                Build a 3D face first to apply anatomical simulations.
              </p>
            )}

            <div className="rounded-lg border border-border/80">
              <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
                <Syringe className="h-3.5 w-3.5 text-primary" />
                <span className="text-xs font-medium">Dermal Fillers</span>
              </div>
              <ul className="p-1">
                {FILLER_REGION_LIST.map((region) => {
                  const isActive = fillers.some(
                    (filler) => filler.regionId === region.id
                  );

                  return (
                    <li key={region.id}>
                      <button
                        type="button"
                        disabled={!proceduresReady || isDetecting}
                        onClick={() => handleAddFiller(region.id)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                          isActive
                            ? "bg-accent-muted/50 text-primary"
                            : "text-muted-foreground hover:bg-panel-elevated hover:text-foreground",
                          (!proceduresReady || isDetecting) &&
                            "cursor-not-allowed opacity-50"
                        )}
                      >
                        <Layers3 className="h-3 w-3 shrink-0 opacity-60" />
                        {region.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="rounded-lg border border-border/80">
              <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
                <Wind className="h-3.5 w-3.5 text-primary" />
                <span className="text-xs font-medium">Thread Lift</span>
              </div>
              <ul className="p-1">
                {(
                  [
                    ["jawline", "Jawline"],
                    ["mid-face", "Mid-Face"],
                    ["fox-eye", "Fox Eye"],
                    ["cheeks", "Cheeks"],
                    ["temporal", "Temporal"],
                    ["marionette", "Marionette"],
                    ["nasolabial", "Nasolabial"],
                    ["neck", "Neck"]
                  ] as Array<[ThreadLiftRegionId, string]>
                ).map(([regionId, label]) => (
                  <li key={regionId}>
                    <button
                      type="button"
                      disabled={!proceduresReady || isDetecting}
                      onClick={() => handleAddThread(regionId)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                        threads.some((thread) => thread.regionId === regionId)
                          ? "bg-accent-muted/50 text-primary"
                          : "text-muted-foreground hover:bg-panel-elevated hover:text-foreground",
                        (!proceduresReady || isDetecting) &&
                          "cursor-not-allowed opacity-50"
                      )}
                    >
                      <Layers3 className="h-3 w-3 shrink-0 opacity-60" />
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-border/80">
              <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span className="text-xs font-medium">Botox</span>
              </div>
              <ul className="p-1">
                {BOTOX_REGION_LIST.map((region) => (
                  <li key={region.id}>
                    <button
                      type="button"
                      disabled={!proceduresReady || isDetecting}
                      onClick={() => handleAddBotox(region.id)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                        botoxProcedures.some(
                          (item) => item.regionId === region.id
                        )
                          ? "bg-accent-muted/50 text-primary"
                          : "text-muted-foreground hover:bg-panel-elevated hover:text-foreground",
                        (!proceduresReady || isDetecting) &&
                          "cursor-not-allowed opacity-50"
                      )}
                    >
                      <Layers3 className="h-3 w-3 shrink-0 opacity-60" />
                      {region.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>
      ) : (
        <Panel title="History" className="flex-1 border-0">
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
            <p className="text-xs text-muted-foreground">
              Edit history will appear here as you work on the canvas.
            </p>
          </div>
        </Panel>
      )}
    </aside>
  );
}
