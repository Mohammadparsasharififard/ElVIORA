import { create } from "zustand";

import type {
  CameraProjection,
  FaceMeshData,
  WorkspaceMode
} from "@/features/hybrid-engine/core/types";
import type {
  ReconstructionQuality,
  ReconstructionSource
} from "@/features/hybrid-engine/adapters/mesh-decode";
import { getEngineRegistry } from "@/lib/engine-registry";

export type CameraPreset = "front" | "left_profile" | "right_profile" | "default";

interface HybridState {
  mode: WorkspaceMode;
  wireframe: boolean;
  projection: CameraProjection;
  hdriEnabled: boolean;
  reconstructedMesh: FaceMeshData | null;
  reconstructionSource: ReconstructionSource | null;
  reconstructionVertexCount: number | null;
  reconstructionWarning: string | null;
  reconstructionProgress: number | null;
  reconstructionStage: string | null;
  reconstructionQuality: ReconstructionQuality | null;
  /** null = viewport not mounted yet; true/false after Three.js init attempt */
  webglOk: boolean | null;
  cameraResetToken: number;
  cameraPreset: CameraPreset;
  cameraPresetToken: number;
  setMode: (mode: WorkspaceMode) => void;
  toggleWireframe: () => void;
  toggleProjection: () => void;
  toggleHdri: () => void;
  setReconstructedMesh: (mesh: FaceMeshData | null) => void;
  setReconstructionSource: (source: ReconstructionSource | null) => void;
  setReconstructionVertexCount: (count: number | null) => void;
  setReconstructionWarning: (warning: string | null) => void;
  setReconstructionProgress: (progress: number | null) => void;
  setReconstructionStage: (stage: string | null) => void;
  setReconstructionQuality: (quality: ReconstructionQuality | null) => void;
  setWebglOk: (ok: boolean | null) => void;
  resetCamera: () => void;
  setCameraPreset: (preset: CameraPreset) => void;
}

export const useHybridStore = create<HybridState>((set) => ({
  mode: "2d",
  wireframe: false,
  projection: "perspective",
  hdriEnabled: true,
  reconstructedMesh: null,
  reconstructionSource: null,
  reconstructionVertexCount: null,
  reconstructionWarning: null,
  reconstructionProgress: null,
  reconstructionStage: null,
  reconstructionQuality: null,
  webglOk: null,
  cameraResetToken: 0,
  cameraPreset: "default",
  cameraPresetToken: 0,
  setMode: (mode) => {
    set({ mode });
    getEngineRegistry().sceneManager.setMode(mode);
  },
  toggleWireframe: () => set((state) => ({ wireframe: !state.wireframe })),
  toggleProjection: () =>
    set((state) => ({
      projection:
        state.projection === "perspective" ? "orthographic" : "perspective"
    })),
  toggleHdri: () => set((state) => ({ hdriEnabled: !state.hdriEnabled })),
  setReconstructedMesh: (mesh) => set({ reconstructedMesh: mesh }),
  setReconstructionSource: (source) => set({ reconstructionSource: source }),
  setReconstructionVertexCount: (count) =>
    set({ reconstructionVertexCount: count }),
  setReconstructionWarning: (warning) => set({ reconstructionWarning: warning }),
  setReconstructionProgress: (progress) => set({ reconstructionProgress: progress }),
  setReconstructionStage: (stage) => set({ reconstructionStage: stage }),
  setReconstructionQuality: (quality) => set({ reconstructionQuality: quality }),
  setWebglOk: (ok) => set({ webglOk: ok }),
  resetCamera: () =>
    set((state) => ({
      cameraResetToken: state.cameraResetToken + 1,
      cameraPreset: "default"
    })),
  setCameraPreset: (preset) =>
    set((state) => ({
      cameraPreset: preset,
      cameraPresetToken: state.cameraPresetToken + 1
    }))
}));
