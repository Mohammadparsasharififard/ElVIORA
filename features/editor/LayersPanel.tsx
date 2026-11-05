"use client";

import { Eye, EyeOff, Lock } from "lucide-react";

import { cn } from "@/lib/cn";
import { useWorkspaceStore } from "@/store/workspace-store";

import { Panel } from "./components/Panel";

export function LayersPanel() {
  const layers = useWorkspaceStore((state) => state.layers);
  const selectedLayerId = useWorkspaceStore((state) => state.selectedLayerId);
  const setSelectedLayerId = useWorkspaceStore((state) => state.setSelectedLayerId);
  const toggleLayerVisibility = useWorkspaceStore(
    (state) => state.toggleLayerVisibility
  );

  return (
    <Panel title="Layers" className="border-0">
      <ul className="p-2">
        {[...layers].reverse().map((layer) => {
          const isSelected = selectedLayerId === layer.id;

          return (
            <li key={layer.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => setSelectedLayerId(layer.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelectedLayerId(layer.id);
                  }
                }}
                className={cn(
                  "group flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors",
                  isSelected
                    ? "bg-accent-muted/60 text-foreground"
                    : "text-muted-foreground hover:bg-panel-elevated hover:text-foreground"
                )}
              >
                <button
                  type="button"
                  aria-label={layer.visible ? "Hide layer" : "Show layer"}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleLayerVisibility(layer.id);
                  }}
                  className="shrink-0 rounded p-0.5 hover:text-foreground"
                >
                  {layer.visible ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 opacity-50" />
                  )}
                </button>
                <span className="min-w-0 flex-1 truncate">{layer.name}</span>
                {layer.locked && (
                  <Lock className="h-3 w-3 shrink-0 opacity-50" aria-hidden />
                )}
                <span className="text-[10px] opacity-60">{layer.opacity}%</span>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
