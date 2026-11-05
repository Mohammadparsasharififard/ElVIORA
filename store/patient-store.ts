import { create } from "zustand";

import type { FaceMeshData } from "@/features/hybrid-engine/core/types";
import { useBotoxStore, type BotoxProcedure } from "@/store/botox-store";
import { useFillersStore } from "@/store/fillers-store";
import type { FillerProcedure } from "@/features/procedures/fillers/types";
import { useThreadLiftStore, type ThreadLiftProcedure } from "@/store/threadlift-store";

export interface PatientProfile {
  id: string;
  name: string;
  age: number;
  gender: "female" | "male" | "other";
  consultationDate: string;
  chiefComplaint: string;
  clinicianNotes: string;
}

export interface SavedTreatmentPlan {
  id: string;
  name: string;
  createdAt: string;
  fillers: FillerProcedure[];
  botox: BotoxProcedure[];
  threads: ThreadLiftProcedure[];
  notes: string;
}

interface HistorySnapshot {
  fillers: FillerProcedure[];
  botox: BotoxProcedure[];
  threads: ThreadLiftProcedure[];
}

interface PatientState {
  patient: PatientProfile;
  baselineMesh: FaceMeshData | null;
  plans: SavedTreatmentPlan[];
  activePlanId: string | null;
  undoStack: HistorySnapshot[];
  redoStack: HistorySnapshot[];
  setPatient: (patient: Partial<PatientProfile>) => void;
  setBaselineMesh: (mesh: FaceMeshData | null) => void;
  saveCurrentPlan: (name: string, notes?: string) => string;
  loadPlan: (id: string) => void;
  deletePlan: (id: string) => void;
  pushHistorySnapshot: () => void;
  undo: () => void;
  redo: () => void;
  resetAllProcedures: () => void;
}

const DEFAULT_PATIENT: PatientProfile = {
  id: "ELV-" + Math.floor(100000 + Math.random() * 900000),
  name: "Consultation Patient",
  age: 34,
  gender: "female",
  consultationDate: new Date().toISOString().split("T")[0],
  chiefComplaint: "Facial harmonization & midface contour rejuvenation",
  clinicianNotes: "Patient desires natural refinement of cheek projection and jawline definition."
};

export const usePatientStore = create<PatientState>((set, get) => ({
  patient: DEFAULT_PATIENT,
  baselineMesh: null,
  plans: [],
  activePlanId: null,
  undoStack: [],
  redoStack: [],

  setPatient: (updates) =>
    set((state) => ({ patient: { ...state.patient, ...updates } })),

  setBaselineMesh: (mesh) =>
    set((state) => {
      // Only set baseline once if it does not exist yet (immutable original)
      if (!state.baselineMesh && mesh) {
        return { baselineMesh: { ...mesh } };
      }
      return {};
    }),

  pushHistorySnapshot: () => {
    const currentSnapshot: HistorySnapshot = {
      fillers: JSON.parse(JSON.stringify(useFillersStore.getState().fillers)),
      botox: JSON.parse(JSON.stringify(useBotoxStore.getState().procedures)),
      threads: JSON.parse(JSON.stringify(useThreadLiftStore.getState().threads))
    };
    set((state) => ({
      undoStack: [...state.undoStack.slice(-19), currentSnapshot],
      redoStack: []
    }));
  },

  undo: () => {
    const { undoStack, redoStack } = get();
    if (undoStack.length === 0) return;

    const currentSnapshot: HistorySnapshot = {
      fillers: JSON.parse(JSON.stringify(useFillersStore.getState().fillers)),
      botox: JSON.parse(JSON.stringify(useBotoxStore.getState().procedures)),
      threads: JSON.parse(JSON.stringify(useThreadLiftStore.getState().threads))
    };

    const previous = undoStack[undoStack.length - 1];
    const newUndo = undoStack.slice(0, -1);

    // Restore state
    useFillersStore.setState({ fillers: previous.fillers });
    useBotoxStore.setState({ procedures: previous.botox });
    useThreadLiftStore.setState({ threads: previous.threads });

    set({
      undoStack: newUndo,
      redoStack: [currentSnapshot, ...redoStack.slice(0, 19)]
    });
  },

  redo: () => {
    const { undoStack, redoStack } = get();
    if (redoStack.length === 0) return;

    const currentSnapshot: HistorySnapshot = {
      fillers: JSON.parse(JSON.stringify(useFillersStore.getState().fillers)),
      botox: JSON.parse(JSON.stringify(useBotoxStore.getState().procedures)),
      threads: JSON.parse(JSON.stringify(useThreadLiftStore.getState().threads))
    };

    const next = redoStack[0];
    const newRedo = redoStack.slice(1);

    // Restore state
    useFillersStore.setState({ fillers: next.fillers });
    useBotoxStore.setState({ procedures: next.botox });
    useThreadLiftStore.setState({ threads: next.threads });

    set({
      undoStack: [...undoStack, currentSnapshot],
      redoStack: newRedo
    });
  },

  saveCurrentPlan: (name, notes = "") => {
    const fillers = JSON.parse(JSON.stringify(useFillersStore.getState().fillers));
    const botox = JSON.parse(JSON.stringify(useBotoxStore.getState().procedures));
    const threads = JSON.parse(JSON.stringify(useThreadLiftStore.getState().threads));

    const id = "plan-" + Date.now();
    const newPlan: SavedTreatmentPlan = {
      id,
      name,
      createdAt: new Date().toLocaleString(),
      fillers,
      botox,
      threads,
      notes
    };

    set((state) => ({
      plans: [...state.plans, newPlan],
      activePlanId: id
    }));

    return id;
  },

  loadPlan: (id) => {
    const plan = get().plans.find((p) => p.id === id);
    if (!plan) return;

    // Snapshot before loading
    get().pushHistorySnapshot();

    useFillersStore.setState({
      fillers: JSON.parse(JSON.stringify(plan.fillers))
    });
    useBotoxStore.setState({
      procedures: JSON.parse(JSON.stringify(plan.botox))
    });
    useThreadLiftStore.setState({
      threads: JSON.parse(JSON.stringify(plan.threads))
    });

    set({ activePlanId: id });
  },

  deletePlan: (id) =>
    set((state) => ({
      plans: state.plans.filter((p) => p.id !== id),
      activePlanId: state.activePlanId === id ? null : state.activePlanId
    })),

  resetAllProcedures: () => {
    get().pushHistorySnapshot();
    useFillersStore.getState().clearFillers();
    useBotoxStore.getState().clearBotox();
    useThreadLiftStore.getState().clearThreads();
    set({ activePlanId: null });
  }
}));
