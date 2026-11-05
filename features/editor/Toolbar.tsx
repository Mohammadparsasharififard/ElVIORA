"use client";

import type { ComponentType } from "react";
import {
  Eraser,
  Eye,
  Hand,
  MousePointer2,
  Pencil,
  Pipette,
  Ruler,
  ZoomIn
} from "lucide-react";

import { cn } from "@/lib/cn";
import { useWorkspaceStore } from "@/store/workspace-store";

import type { EditorTool, ToolDefinition } from "./types";

const TOOLS: ToolDefinition[] = [
  { id: "select", label: "Select", shortcut: "V" },
  { id: "hand", label: "Hand", shortcut: "H" },
  { id: "pan", label: "Pan", shortcut: "P" },
  { id: "zoom", label: "Zoom", shortcut: "Z" },
  { id: "brush", label: "Brush", shortcut: "B" },
  { id: "eraser", label: "Eraser", shortcut: "E" },
  { id: "eyedropper", label: "Eyedropper", shortcut: "I" },
  { id: "measure", label: "Measure", shortcut: "M" }
];

const TOOL_ICONS: Record<EditorTool, ComponentType<{ className?: string }>> =
  {
    select: MousePointer2,
    hand: Hand,
    pan: Hand,
    zoom: ZoomIn,
    brush: Pencil,
    eraser: Eraser,
    eyedropper: Pipette,
    measure: Ruler
  };

export function Toolbar() {
  const activeTool = useWorkspaceStore((state) => state.activeTool);
  const setActiveTool = useWorkspaceStore((state) => state.setActiveTool);

  return (
    <aside
      className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-border bg-toolbar py-2"
      aria-label="Editor toolbar"
    >
      {TOOLS.map((tool) => {
        const Icon = TOOL_ICONS[tool.id];
        const isActive = activeTool === tool.id;

        return (
          <button
            key={tool.id}
            type="button"
            title={`${tool.label}${tool.shortcut ? ` (${tool.shortcut})` : ""}`}
            aria-label={tool.label}
            aria-pressed={isActive}
            onClick={() => setActiveTool(tool.id)}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors",
              "hover:bg-panel-elevated hover:text-foreground",
              isActive && "bg-accent-muted text-primary"
            )}
          >
            <Icon className="h-4 w-4" />
          </button>
        );
      })}

      <div className="mt-auto flex flex-col items-center gap-1 pb-1">
        <button
          type="button"
          title="Preview"
          aria-label="Preview"
          className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
        >
          <Eye className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
