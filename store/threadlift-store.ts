import { create } from "zustand";

import type { ThreadLiftVector } from "@/features/hybrid-engine/core/types";
import { useWorkspaceStore } from "@/store/workspace-store";

export type ThreadLiftRegionId =
  | "jawline"
  | "mid-face"
  | "fox-eye"
  | "neck"
  | "temporal"
  | "cheeks"
  | "marionette"
  | "nasolabial";

export interface ThreadLiftProcedure {
  id: string;
  regionId: ThreadLiftRegionId;
  label: string;
  vector: ThreadLiftVector;
  visible: boolean;
}

const THREAD_LIFT_LABELS: Record<ThreadLiftRegionId, string> = {
  jawline: "Jawline Thread Lift",
  "mid-face": "Mid-Face Thread Lift",
  "fox-eye": "Fox Eye Thread Lift",
  neck: "Neck Thread Lift",
  temporal: "Temporal Thread Lift",
  cheeks: "Cheek Thread Lift",
  marionette: "Marionette Thread Lift",
  nasolabial: "Nasolabial Thread Lift"
};

interface ThreadLiftState {
  threads: ThreadLiftProcedure[];
  addThread: (regionId: ThreadLiftRegionId) => string;
  removeThread: (id: string) => void;
  setThreadVisible: (id: string, visible: boolean) => void;
  updateThreadStrength: (id: string, strength: number) => void;
  getThreadVectors: () => ThreadLiftVector[];
  clearThreads: () => void;
}

function defaultVector(regionId: ThreadLiftRegionId): ThreadLiftVector {
  const regionOffsets: Record<ThreadLiftRegionId, { entry: [number, number, number]; exit: [number, number, number] }> = {
    jawline: { entry: [-0.5, -0.4, 0.05], exit: [-0.35, -0.2, 0.1] },
    "mid-face": { entry: [-0.25, 0.0, 0.08], exit: [-0.15, 0.2, 0.12] },
    "fox-eye": { entry: [-0.35, 0.35, 0.05], exit: [-0.2, 0.45, 0.1] },
    neck: { entry: [0.0, -0.55, 0.02], exit: [0.0, -0.35, 0.06] },
    temporal: { entry: [-0.55, 0.25, 0.04], exit: [-0.4, 0.35, 0.08] },
    cheeks: { entry: [-0.3, 0.05, 0.1], exit: [-0.2, 0.15, 0.14] },
    marionette: { entry: [-0.15, -0.25, 0.06], exit: [-0.1, -0.1, 0.1] },
    nasolabial: { entry: [-0.08, -0.05, 0.08], exit: [-0.04, 0.05, 0.12] }
  };

  const offset = regionOffsets[regionId];
  return {
    id: `vector-${regionId}`,
    entry: { x: offset.entry[0], y: offset.entry[1], z: offset.entry[2] },
    exit: { x: offset.exit[0], y: offset.exit[1], z: offset.exit[2] },
    direction: {
      x: offset.exit[0] - offset.entry[0],
      y: offset.exit[1] - offset.entry[1],
      z: offset.exit[2] - offset.entry[2]
    },
    strength: 55,
    elasticity: 60,
    naturalness: 70
  };
}

export const useThreadLiftStore = create<ThreadLiftState>((set, get) => ({
  threads: [],
  addThread: (regionId) => {
    const id = `thread-${regionId}-${Date.now()}`;
    const vector = { ...defaultVector(regionId), id: `vector-${id}` };
    const thread: ThreadLiftProcedure = {
      id,
      regionId,
      label: THREAD_LIFT_LABELS[regionId],
      vector,
      visible: true
    };

    set((state) => ({ threads: [...state.threads, thread] }));
    useWorkspaceStore.getState().addProcedureLayer({
      id,
      name: thread.label,
      type: "procedure",
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: "normal",
      procedureId: id,
      procedureKind: "thread-lift"
    });

    return id;
  },
  removeThread: (id) => {
    set((state) => ({
      threads: state.threads.filter((thread) => thread.id !== id)
    }));
    useWorkspaceStore.getState().removeLayer(id);
  },
  setThreadVisible: (id, visible) =>
    set((state) => ({
      threads: state.threads.map((thread) =>
        thread.id === id ? { ...thread, visible } : thread
      )
    })),
  updateThreadStrength: (id, strength) =>
    set((state) => ({
      threads: state.threads.map((thread) =>
        thread.id === id
          ? {
              ...thread,
              vector: {
                ...thread.vector,
                strength: Math.min(100, Math.max(0, strength))
              }
            }
          : thread
      )
    })),
  getThreadVectors: () =>
    get()
      .threads.filter((thread) => thread.visible)
      .map((thread) => thread.vector),
  clearThreads: () => {
    const ids = get().threads.map((thread) => thread.id);
    set({ threads: [] });
    ids.forEach((id) => useWorkspaceStore.getState().removeLayer(id));
  }
}));
