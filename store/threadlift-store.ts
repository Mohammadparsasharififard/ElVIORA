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
  side?: "left" | "right";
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
  addThread: (regionId: ThreadLiftRegionId, side?: "left" | "right") => string;
  removeThread: (id: string) => void;
  setThreadVisible: (id: string, visible: boolean) => void;
  updateThreadStrength: (id: string, strength: number) => void;
  updateThreadElasticity: (id: string, elasticity: number) => void;
  getThreadVectors: () => ThreadLiftVector[];
  clearThreads: () => void;
}

function defaultVector(regionId: ThreadLiftRegionId): ThreadLiftVector {
  // FLAME metric 3D space surface coordinates [X, Y, Z]
  // Entry = Upper fixation/anchor point (temporal fascia / pre-auricular)
  // Exit = Distal tissue purchase/grab point (malar fat pad / jowl / oral commissure)
  const regionOffsets: Record<
    ThreadLiftRegionId,
    { entry: [number, number, number]; exit: [number, number, number] }
  > = {
    jawline: {
      entry: [-0.0582, 1.4476, -0.0046],
      exit: [-0.019, 1.3904, 0.0078]
    },
    "mid-face": {
      entry: [-0.068, 1.5036, 0.0177],
      exit: [-0.0298, 1.4231, 0.0454]
    },
    "fox-eye": {
      entry: [-0.0616, 1.5553, 0.0231],
      exit: [-0.0454, 1.5025, 0.0486]
    },
    neck: {
      entry: [-0.0347, 1.3507, -0.0069],
      exit: [-0.0116, 1.3239, 0.0015]
    },
    temporal: {
      entry: [-0.0629, 1.576, 0.0098],
      exit: [-0.0483, 1.5201, 0.0395]
    },
    cheeks: {
      entry: [-0.0696, 1.4935, 0.0069],
      exit: [-0.0317, 1.4328, 0.0526]
    },
    marionette: {
      entry: [-0.0616, 1.4614, 0.0099],
      exit: [-0.0155, 1.4087, 0.0278]
    },
    nasolabial: {
      entry: [-0.0632, 1.4794, 0.0227],
      exit: [-0.0166, 1.4186, 0.059]
    }
  };

  const offset = regionOffsets[regionId];
  // Direction vectors point from distal tissue grab (exit) upward toward fixation anchor (entry)
  return {
    id: `vector-${regionId}`,
    entry: { x: offset.entry[0], y: offset.entry[1], z: offset.entry[2] },
    exit: { x: offset.exit[0], y: offset.exit[1], z: offset.exit[2] },
    direction: {
      x: offset.entry[0] - offset.exit[0],
      y: offset.entry[1] - offset.exit[1],
      z: offset.entry[2] - offset.exit[2]
    },
    strength: 55,
    elasticity: 60,
    naturalness: 70
  };
}

export const useThreadLiftStore = create<ThreadLiftState>((set, get) => ({
  threads: [],
  addThread: (regionId, side) => {
    const existing = get().threads.filter((t) => t.regionId === regionId);
    const chosenSide = side ?? (existing.length % 2 === 1 ? "right" : "left");
    const id = `thread-${regionId}-${chosenSide}-${Date.now()}`;
    const baseVec = defaultVector(regionId);
    const isRight = chosenSide === "right";

    const vector: ThreadLiftVector = {
      ...baseVec,
      id: `vector-${id}`,
      entry: {
        x: isRight ? -baseVec.entry.x : baseVec.entry.x,
        y: baseVec.entry.y,
        z: baseVec.entry.z
      },
      exit: {
        x: isRight ? -baseVec.exit.x : baseVec.exit.x,
        y: baseVec.exit.y,
        z: baseVec.exit.z
      },
      direction: {
        x: isRight ? -baseVec.direction.x : baseVec.direction.x,
        y: baseVec.direction.y,
        z: baseVec.direction.z
      }
    };

    const sideLabel = chosenSide === "right" ? " (Right)" : " (Left)";
    const thread: ThreadLiftProcedure = {
      id,
      regionId,
      side: chosenSide,
      label: `${THREAD_LIFT_LABELS[regionId]}${sideLabel}`,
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
  updateThreadElasticity: (id, elasticity) =>
    set((state) => ({
      threads: state.threads.map((thread) =>
        thread.id === id
          ? {
              ...thread,
              vector: {
                ...thread.vector,
                elasticity: Math.min(100, Math.max(0, elasticity))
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
