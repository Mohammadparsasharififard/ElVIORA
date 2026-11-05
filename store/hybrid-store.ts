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

export type CameraPreset =
  | "front"
  | "left_oblique"
  | "right_oblique"
  | "left_profile"
  | "right_profile"
  | "default";

interface HybridState {
  mode: WorkspaceMode;
  wireframe: boolean;
  projection: CameraProjection;
  hdriEnabled: boolean;
  show3DLandmarks: boolean;
  showAnatomicalMuscles: boolean;
  showThreadCurves: boolean;
  showHeatmap: boolean;
  selected3DRegion: string | null;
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
  toggle3DLandmarks: () => void;
  toggleAnatomicalMuscles: () => void;
  toggleThreadCurves: () => void;
  toggleHeatmap: () => void;
  setSelected3DRegion: (region: string | null) => void;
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
  show3DLandmarks: false,
  showAnatomicalMuscles: false,
  showThreadCurves: true,
  showHeatmap: false,
  selected3DRegion: null,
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
  toggle3DLandmarks: () =>
    set((state) => ({ show3DLandmarks: !state.show3DLandmarks })),
  toggleAnatomicalMuscles: () =>
    set((state) => ({ showAnatomicalMuscles: !state.showAnatomicalMuscles })),
  toggleThreadCurves: () =>
    set((state) => ({ showThreadCurves: !state.showThreadCurves })),
  toggleHeatmap: () => set((state) => ({ showHeatmap: !state.showHeatmap })),
  setSelected3DRegion: (region) => set({ selected3DRegion: region }),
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
