import { create } from "zustand";

import type { ProcedureDefinition } from "@/features/hybrid-engine/core/types";
import { useWorkspaceStore } from "@/store/workspace-store";

export type BotoxRegionId =
  | "forehead"
  | "glabella"
  | "crows-feet"
  | "bunny-lines"
  | "brow-lift";

const BOTOX_LABELS: Record<BotoxRegionId, string> = {
  forehead: "Forehead Botox",
  glabella: "Glabella Botox",
  "crows-feet": "Crow's Feet Botox",
  "bunny-lines": "Bunny Lines Botox",
  "brow-lift": "Brow Lift Botox"
};

export interface BotoxProcedure {
  id: string;
  regionId: BotoxRegionId;
  label: string;
  intensity: number;
  naturalness: number;
  visible: boolean;
}

interface BotoxState {
  procedures: BotoxProcedure[];
  addBotox: (regionId: BotoxRegionId) => string;
  removeBotox: (id: string) => void;
  setBotoxVisible: (id: string, visible: boolean) => void;
  setBotoxIntensity: (id: string, intensity: number) => void;
  getProcedureDefinitions: () => ProcedureDefinition[];
  clearBotox: () => void;
}

export const useBotoxStore = create<BotoxState>((set, get) => ({
  procedures: [],
  addBotox: (regionId) => {
    const id = `botox-${regionId}-${Date.now()}`;
    const procedure: BotoxProcedure = {
      id,
      regionId,
      label: BOTOX_LABELS[regionId],
      intensity: 50,
      naturalness: 70,
      visible: true
    };

    set((state) => ({ procedures: [...state.procedures, procedure] }));
    useWorkspaceStore.getState().addProcedureLayer({
      id,
      name: procedure.label,
      type: "procedure",
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: "normal",
      procedureId: id,
      procedureKind: "botox"
    });

    return id;
  },
  removeBotox: (id) => {
    set((state) => ({
      procedures: state.procedures.filter((item) => item.id !== id)
    }));
    useWorkspaceStore.getState().removeLayer(id);
  },
  setBotoxVisible: (id, visible) =>
    set((state) => ({
      procedures: state.procedures.map((item) =>
        item.id === id ? { ...item, visible } : item
      )
    })),
  setBotoxIntensity: (id, intensity) =>
    set((state) => ({
      procedures: state.procedures.map((item) =>
        item.id === id
          ? { ...item, intensity: Math.min(100, Math.max(0, intensity)) }
          : item
      )
    })),
  getProcedureDefinitions: () =>
    get()
      .procedures.filter((item) => item.visible)
      .map((item) => ({
        id: item.id,
        type: "botox" as const,
        regionId: item.regionId,
        params: {
          intensity: item.intensity,
          naturalness: item.naturalness
        },
        visible: item.visible
      })),
  clearBotox: () => {
    const ids = get().procedures.map((item) => item.id);
    set({ procedures: [] });
    ids.forEach((id) => useWorkspaceStore.getState().removeLayer(id));
  }
}));

export const BOTOX_REGION_LIST = Object.entries(BOTOX_LABELS).map(
  ([id, label]) => ({
    id: id as BotoxRegionId,
    label
  })
);
