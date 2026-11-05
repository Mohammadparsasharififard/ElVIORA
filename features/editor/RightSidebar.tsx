"use client";

import { AnalysisPanel } from "@/features/analysis/AnalysisPanel";
import { MeasurementsPanel } from "@/features/analysis/MeasurementsPanel";
import { DiagnosticsPanel } from "@/features/hybrid-engine/DiagnosticsPanel";
import { cn } from "@/lib/cn";
import { useWorkspaceStore } from "@/store/workspace-store";

import { LayersPanel } from "./LayersPanel";
import { PropertiesPanel } from "./PropertiesPanel";
import type { RightPanelTab } from "./types";

const TABS: Array<{ id: RightPanelTab; label: string }> = [
  { id: "layers", label: "Layers" },
  { id: "analysis", label: "Analysis" },
  { id: "properties", label: "Properties" },
  { id: "diagnostics", label: "Diagnostics" }
];

export function RightSidebar() {
  const activeTab = useWorkspaceStore((state) => state.rightPanelTab);
  const setActiveTab = useWorkspaceStore((state) => state.setRightPanelTab);

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-border bg-panel min-h-0">
      <div className="flex h-9 shrink-0 border-b border-border">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex-1 truncate px-1 text-[10px] font-medium uppercase tracking-wide transition-colors",
              activeTab === tab.id
                ? "border-b-2 border-primary text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {activeTab === "layers" && <LayersPanel />}
        {activeTab === "analysis" && (
          <div className="flex flex-col">
            <AnalysisPanel />
            <MeasurementsPanel />
          </div>
        )}
        {activeTab === "properties" && <PropertiesPanel />}
        {activeTab === "diagnostics" && <DiagnosticsPanel />}
      </div>
    </aside>
  );
}
