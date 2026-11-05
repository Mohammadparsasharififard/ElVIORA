import { create } from "zustand";

import type { ProcedureDefinition } from "@/features/hybrid-engine/core/types";
import { useWorkspaceStore } from "@/store/workspace-store";

export type BotoxRegionId =
  | "forehead"
  | "glabella"
  | "procerus"
  | "crows-feet"
  | "bunny-lines"
  | "brow-lift"
  | "dao"
  | "mentalis"
  | "masseter";

export const BOTOX_METADATA: Record<
  BotoxRegionId,
  { label: string; muscle: string; defaultUnits: number; unitRange: [number, number] }
> = {
  forehead: {
    label: "Forehead (Frontalis)",
    muscle: "M. Frontalis",
    defaultUnits: 14,
    unitRange: [8, 24]
  },
  glabella: {
    label: "Glabella (Corrugator)",
    muscle: "M. Corrugator supercilii",
    defaultUnits: 16,
    unitRange: [12, 24]
  },
  procerus: {
    label: "Nasal Root (Procerus)",
    muscle: "M. Procerus",
    defaultUnits: 6,
    unitRange: [4, 10]
  },
  "crows-feet": {
    label: "Crow's Feet (Orbicularis Oculi)",
    muscle: "M. Orbicularis oculi",
    defaultUnits: 12,
    unitRange: [8, 20]
  },
  "bunny-lines": {
    label: "Bunny Lines (Nasalis)",
    muscle: "M. Nasalis",
    defaultUnits: 6,
    unitRange: [4, 8]
  },
  "brow-lift": {
    label: "Lateral Brow Lift",
    muscle: "M. Orbicularis oculi (superolateral)",
    defaultUnits: 4,
    unitRange: [2, 6]
  },
  dao: {
    label: "Mouth Corner (DAO)",
    muscle: "M. Depressor anguli oris",
    defaultUnits: 6,
    unitRange: [4, 8]
  },
  mentalis: {
    label: "Chin Dimpling (Mentalis)",
    muscle: "M. Mentalis",
    defaultUnits: 8,
    unitRange: [4, 12]
  },
  masseter: {
    label: "Jawline Slimming (Masseter)",
    muscle: "M. Masseter",
    defaultUnits: 25,
    unitRange: [20, 45]
  }
};

const BOTOX_LABELS: Record<BotoxRegionId, string> = Object.fromEntries(
  Object.entries(BOTOX_METADATA).map(([id, meta]) => [id, meta.label])
) as Record<BotoxRegionId, string>;

export interface BotoxProcedure {
  id: string;
  regionId: BotoxRegionId;
  label: string;
  muscle: string;
  units: number;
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
  setBotoxUnits: (id: string, units: number) => void;
  getProcedureDefinitions: () => ProcedureDefinition[];
  clearBotox: () => void;
}

export const useBotoxStore = create<BotoxState>((set, get) => ({
  procedures: [],
  addBotox: (regionId) => {
    const id = `botox-${regionId}-${Date.now()}`;
    const meta = BOTOX_METADATA[regionId];
    const procedure: BotoxProcedure = {
      id,
      regionId,
      label: meta.label,
      muscle: meta.muscle,
      units: meta.defaultUnits,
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
  setBotoxUnits: (id, units) =>
    set((state) => ({
      procedures: state.procedures.map((item) =>
        item.id === id
          ? { ...item, units: Math.max(1, units) }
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
