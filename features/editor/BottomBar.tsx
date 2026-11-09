"use client";

import { useState } from "react";
import {
  FileText,
  Redo2,
  RotateCcw,
  Save,
  Sparkles,
  Syringe,
  Undo2,
  Wind,
  X
} from "lucide-react";

import { ClinicalConsultationReport } from "@/features/reports/ClinicalConsultationReport";
import { cn } from "@/lib/cn";
import { useBotoxStore } from "@/store/botox-store";
import { getFillerVolumeMl, useFillersStore } from "@/store/fillers-store";
import { usePatientStore } from "@/store/patient-store";
import { useThreadLiftStore } from "@/store/threadlift-store";

export function BottomBar() {
  const fillers = useFillersStore((state) => state.fillers);
  const removeFiller = useFillersStore((state) => state.removeFiller);
  const botoxProcedures = useBotoxStore((state) => state.procedures);
  const removeBotox = useBotoxStore((state) => state.removeBotox);
  const threads = useThreadLiftStore((state) => state.threads);
  const removeThread = useThreadLiftStore((state) => state.removeThread);

  const undoStack = usePatientStore((state) => state.undoStack);
  const redoStack = usePatientStore((state) => state.redoStack);
  const undo = usePatientStore((state) => state.undo);
  const redo = usePatientStore((state) => state.redo);
  const resetAllProcedures = usePatientStore((state) => state.resetAllProcedures);
  const saveCurrentPlan = usePatientStore((state) => state.saveCurrentPlan);

  const [isReportOpen, setIsReportOpen] = useState(false);
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [saveName, setSaveName] = useState("");

  const activeFillers = fillers.filter((f) => f.visible && f.amount > 0);
  const activeBotox = botoxProcedures.filter((b) => b.visible && b.units > 0);
  const activeThreads = threads.filter((t) => t.visible);

  const totalProcedures =
    activeFillers.length + activeBotox.length + activeThreads.length;
  const totalFillerVolume = activeFillers.reduce((acc, f) => acc + getFillerVolumeMl(f), 0);
  const totalBotoxUnits = activeBotox.reduce((acc, b) => acc + b.units, 0);

  const handleQuickSave = () => {
    if (!saveName.trim()) return;
    saveCurrentPlan(saveName.trim());
    setSaveName("");
    setShowSavePrompt(false);
  };

  return (
    <>
      <footer
        className="flex h-11 shrink-0 items-center justify-between border-t border-border/80 bg-panel/95 px-3 backdrop-blur-sm"
        aria-label="Simulation timeline and action controls"
      >
        {/* Left: Active Treatment Chips */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pr-3">
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Plan ({totalProcedures}):
          </span>

          {totalProcedures === 0 && (
            <span className="text-[11px] text-muted-foreground italic">
              No active procedures selected.
            </span>
          )}

          {activeFillers.map((filler) => (
            <div
              key={filler.id}
              className="flex shrink-0 items-center gap-1 rounded bg-primary/10 px-2 py-0.5 text-[11px] text-primary shadow-[inset_0_0_0_1px_rgba(197,165,114,0.3)]"
            >
              <Syringe className="h-2.5 w-2.5" />
              <span className="font-medium">{filler.label}</span>
              <span className="font-mono text-[10px] opacity-80">
                {getFillerVolumeMl(filler).toFixed(1)} mL
              </span>
              <button
                type="button"
                onClick={() => removeFiller(filler.id)}
                className="ml-0.5 rounded p-0.5 hover:bg-primary/20"
                title="Remove procedure"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}

          {activeBotox.map((botox) => (
            <div
              key={botox.id}
              className="flex shrink-0 items-center gap-1 rounded bg-violet-500/10 px-2 py-0.5 text-[11px] text-violet-300 shadow-[inset_0_0_0_1px_rgba(167,139,250,0.3)]"
            >
              <Sparkles className="h-2.5 w-2.5" />
              <span className="font-medium">{botox.label}</span>
              <span className="font-mono text-[10px] opacity-80">{botox.units}U</span>
              <button
                type="button"
                onClick={() => removeBotox(botox.id)}
                className="ml-0.5 rounded p-0.5 hover:bg-violet-500/20"
                title="Remove procedure"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}

          {activeThreads.map((thread) => (
            <div
              key={thread.id}
              className="flex shrink-0 items-center gap-1 rounded bg-fuchsia-500/10 px-2 py-0.5 text-[11px] text-fuchsia-300 shadow-[inset_0_0_0_1px_rgba(217,70,239,0.3)]"
            >
              <Wind className="h-2.5 w-2.5" />
              <span className="font-medium">{thread.label}</span>
              <span className="font-mono text-[10px] opacity-80">
                {Math.round(thread.vector.strength)}%
              </span>
              <button
                type="button"
                onClick={() => removeThread(thread.id)}
                className="ml-0.5 rounded p-0.5 hover:bg-fuchsia-500/20"
                title="Remove thread"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}

          {totalProcedures > 0 && (
            <span className="shrink-0 text-[10px] text-muted-foreground">
              Total: {totalFillerVolume.toFixed(2)}mL filler • {totalBotoxUnits}U botox
            </span>
          )}
        </div>

        {/* Right: Actions (Undo, Redo, Reset, Save Plan, Export Report) */}
        <div className="flex shrink-0 items-center gap-1.5 pl-2 border-l border-border/60">
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={undo}
            className={cn(
              "flex h-7 items-center gap-1 rounded px-2 text-xs text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground",
              undoStack.length === 0 && "cursor-not-allowed opacity-40"
            )}
            title="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline text-[11px]">Undo</span>
          </button>

          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={redo}
            className={cn(
              "flex h-7 items-center gap-1 rounded px-2 text-xs text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground",
              redoStack.length === 0 && "cursor-not-allowed opacity-40"
            )}
            title="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline text-[11px]">Redo</span>
          </button>

          <button
            type="button"
            disabled={totalProcedures === 0}
            onClick={resetAllProcedures}
            className={cn(
              "flex h-7 items-center gap-1 rounded px-2 text-xs text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-red-400",
              totalProcedures === 0 && "cursor-not-allowed opacity-40"
            )}
            title="Reset All Treatments to Baseline"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline text-[11px]">Reset</span>
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={totalProcedures === 0}
              onClick={() => setShowSavePrompt(!showSavePrompt)}
              className={cn(
                "flex h-7 items-center gap-1 rounded bg-panel-elevated px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-border/60",
                totalProcedures === 0 && "cursor-not-allowed opacity-40"
              )}
            >
              <Save className="h-3.5 w-3.5 text-primary" />
              <span className="text-[11px]">Save Plan</span>
            </button>

            {showSavePrompt && (
              <div className="absolute bottom-9 right-0 z-40 w-56 rounded-lg border border-border bg-panel p-2 shadow-xl">
                <p className="mb-1 text-[10px] font-semibold uppercase text-muted-foreground">
                  Save Named Plan
                </p>
                <input
                  type="text"
                  placeholder="e.g. Plan A: Rejuvenation"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  className="mb-2 w-full rounded border border-border bg-background px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
                  autoFocus
                />
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setShowSavePrompt(false)}
                    className="rounded px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-panel-elevated"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickSave}
                    className="rounded bg-primary px-2.5 py-0.5 text-[10px] font-medium text-primary-foreground hover:bg-primary/90"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsReportOpen(true)}
            className="flex h-7 items-center gap-1.5 rounded bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 shadow-sm"
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="text-[11px]">Consultation Report</span>
          </button>
        </div>
      </footer>

      {/* Clinical Consultation Report Modal */}
      <ClinicalConsultationReport
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
      />
    </>
  );
}
