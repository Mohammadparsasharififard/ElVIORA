import { create } from "zustand";

import type { EditorLayer } from "@/features/editor/types";
import { useFillersStore } from "@/store/fillers-store";
import { useThreadLiftStore } from "@/store/threadlift-store";
import { useBotoxStore } from "@/store/botox-store";

import type {
  EditorTool,
  RightPanelTab,
  SidebarSection
} from "@/features/editor/types";

const DEFAULT_LAYERS: EditorLayer[] = [
  {
    id: "layer-background",
    name: "Background",
    type: "image",
    visible: true,
    locked: true,
    opacity: 100,
    blendMode: "normal"
  },
  {
    id: "layer-original",
    name: "Original Portrait",
    type: "image",
    visible: true,
    locked: false,
    opacity: 100,
    blendMode: "normal"
  },
  {
    id: "layer-analysis",
    name: "Analysis Overlay",
    type: "adjustment",
    visible: false,
    locked: false,
    opacity: 60,
    blendMode: "overlay"
  }
];

interface WorkspaceState {
  activeTool: EditorTool;
  selectedLayerId: string | null;
  layers: EditorLayer[];
  sidebarSection: SidebarSection;
  rightPanelTab: RightPanelTab;
  setActiveTool: (tool: EditorTool) => void;
  setSelectedLayerId: (layerId: string | null) => void;
  setSidebarSection: (section: SidebarSection) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  addProcedureLayer: (layer: EditorLayer) => void;
  removeLayer: (layerId: string) => void;
  toggleLayerVisibility: (layerId: string) => void;
  setLayerOpacity: (layerId: string, opacity: number) => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  activeTool: "select",
  selectedLayerId: "layer-original",
  layers: DEFAULT_LAYERS,
  sidebarSection: "procedures",
  rightPanelTab: "analysis",
  setActiveTool: (tool) => set({ activeTool: tool }),
  setSelectedLayerId: (layerId) => set({ selectedLayerId: layerId }),
  setSidebarSection: (section) => set({ sidebarSection: section }),
  setRightPanelTab: (tab) => set({ rightPanelTab: tab }),
  addProcedureLayer: (layer) =>
    set((state) => ({
      layers: [...state.layers, layer],
      selectedLayerId: layer.id
    })),
  removeLayer: (layerId) =>
    set((state) => {
      const nextLayers = state.layers.filter((layer) => layer.id !== layerId);
      const selectedStillExists = nextLayers.some(
        (layer) => layer.id === state.selectedLayerId
      );

      return {
        layers: nextLayers,
        selectedLayerId: selectedStillExists
          ? state.selectedLayerId
          : "layer-original"
      };
    }),
  toggleLayerVisibility: (layerId) => {
    const layer = get().layers.find((item) => item.id === layerId);
    if (!layer) {
      return;
    }

    const nextVisible = !layer.visible;

    if (layer.procedureKind === "filler" && layer.procedureId) {
      useFillersStore.getState().setFillerVisible(layer.procedureId, nextVisible);
    }

    if (layer.procedureKind === "thread-lift" && layer.procedureId) {
      useThreadLiftStore
        .getState()
        .setThreadVisible(layer.procedureId, nextVisible);
    }

    if (layer.procedureKind === "botox" && layer.procedureId) {
      useBotoxStore.getState().setBotoxVisible(layer.procedureId, nextVisible);
    }

    set((state) => ({
      layers: state.layers.map((item) =>
        item.id === layerId ? { ...item, visible: nextVisible } : item
      )
    }));
  },
  setLayerOpacity: (layerId, opacity) =>
    set((state) => ({
      layers: state.layers.map((layer) =>
        layer.id === layerId ? { ...layer, opacity } : layer
      )
    }))
}));
