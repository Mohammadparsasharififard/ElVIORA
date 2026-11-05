import { create } from "zustand";

import { detectFaceLandmarks } from "@/features/analysis/detect-face";
import { computeFacialMeasurements } from "@/features/analysis/measurements";
import type {
  AnalysisStatus,
  FaceDetectionResult,
  FacialMeasurements
} from "@/features/analysis/types";
import type { PortraitView } from "@/features/upload/types";

type FaceByView = Record<PortraitView, FaceDetectionResult | null>;
type MeasurementsByView = Record<PortraitView, FacialMeasurements | null>;

function createEmptyFaceByView(): FaceByView {
  return {
    front: null,
    left_oblique: null,
    right_oblique: null,
    left_profile: null,
    right_profile: null
  };
}

function createEmptyMeasurementsByView(): MeasurementsByView {
  return {
    front: null,
    left_oblique: null,
    right_oblique: null,
    left_profile: null,
    right_profile: null
  };
}

interface AnalysisState {
  face: FaceDetectionResult | null;
  measurements: FacialMeasurements | null;
  faceByView: FaceByView;
  measurementsByView: MeasurementsByView;
  status: AnalysisStatus;
  viewStatus: Record<PortraitView, AnalysisStatus>;
  error: string | null;
  showMesh: boolean;
  showLandmarks: boolean;
  showBoundingBox: boolean;
  showMeasurements: boolean;
  showFrontalDiagram: boolean;
  showProfileDiagram: boolean;
  showHarmonyGuide: boolean;
  /** Which capture still drives the 2D canvas / analysis overlays. */
  analysisView: PortraitView;
  detectFace: (image: HTMLImageElement, view?: PortraitView) => Promise<void>;
  clearAnalysis: () => void;
  clearViewAnalysis: (view: PortraitView) => void;
  setAnalysisView: (view: PortraitView) => void;
  toggleMesh: () => void;
  toggleLandmarks: () => void;
  toggleBoundingBox: () => void;
  toggleMeasurements: () => void;
  setShowMesh: (show: boolean) => void;
  setShowLandmarks: (show: boolean) => void;
  setShowBoundingBox: (show: boolean) => void;
  setShowMeasurements: (show: boolean) => void;
  setShowFrontalDiagram: (show: boolean) => void;
  setShowProfileDiagram: (show: boolean) => void;
  setShowHarmonyGuide: (show: boolean) => void;
}

const idleViewStatus = (): Record<PortraitView, AnalysisStatus> => ({
  front: "idle",
  left_oblique: "idle",
  right_oblique: "idle",
  left_profile: "idle",
  right_profile: "idle"
});

export const useAnalysisStore = create<AnalysisState>((set) => ({
  face: null,
  measurements: null,
  faceByView: createEmptyFaceByView(),
  measurementsByView: createEmptyMeasurementsByView(),
  status: "idle",
  viewStatus: idleViewStatus(),
  error: null,
  showMesh: true,
  showLandmarks: false,
  showBoundingBox: true,
  showMeasurements: true,
  showFrontalDiagram: false,
  showProfileDiagram: false,
  showHarmonyGuide: true,
  analysisView: "front",
  detectFace: async (image, view = "front") => {
    set((state) => ({
      viewStatus: { ...state.viewStatus, [view]: "detecting" },
      status: state.analysisView === view ? "detecting" : state.status,
      error: state.analysisView === view ? null : state.error
    }));

    try {
      const face = await detectFaceLandmarks(image);
      const measurements = computeFacialMeasurements(face.landmarks);

      set((state) => {
        const faceByView = { ...state.faceByView, [view]: face };
        const measurementsByView = {
          ...state.measurementsByView,
          [view]: measurements
        };
        const isActive = state.analysisView === view;

        return {
          faceByView,
          measurementsByView,
          viewStatus: { ...state.viewStatus, [view]: "ready" },
          ...(isActive
            ? {
                face,
                measurements,
                status: "ready" as const,
                error: null
              }
            : {})
        };
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Face detection failed. Please try another portrait.";

      set((state) => ({
        viewStatus: { ...state.viewStatus, [view]: "error" },
        ...(state.analysisView === view
          ? {
              face: null,
              measurements: null,
              status: "error" as const,
              error: message
            }
          : {})
      }));
    }
  },
  clearAnalysis: () =>
    set({
      face: null,
      measurements: null,
      faceByView: createEmptyFaceByView(),
      measurementsByView: createEmptyMeasurementsByView(),
      status: "idle",
      viewStatus: idleViewStatus(),
      error: null,
      analysisView: "front"
    }),
  setAnalysisView: (view) =>
    set((state) => {
      const face = state.faceByView[view];
      const measurements = state.measurementsByView[view];
      const viewStatus = state.viewStatus[view];
      const isProfile =
        view === "left_profile" || view === "right_profile";
      return {
        analysisView: view,
        face,
        measurements,
        // Profile ABC only makes sense on L/R stills — turn it on when switching.
        ...(isProfile ? { showProfileDiagram: true } : {}),
        status:
          viewStatus === "ready"
            ? "ready"
            : viewStatus === "detecting"
              ? "detecting"
              : viewStatus === "error"
                ? "error"
                : face
                  ? "ready"
                  : "idle",
        error: viewStatus === "error" ? state.error : null
      };
    }),
  clearViewAnalysis: (view) =>
    set((state) => {
      const faceByView = { ...state.faceByView, [view]: null };
      const measurementsByView = {
        ...state.measurementsByView,
        [view]: null
      };

      return {
        faceByView,
        measurementsByView,
        viewStatus: { ...state.viewStatus, [view]: "idle" },
        ...(view === "front"
          ? { face: null, measurements: null, status: "idle" as const }
          : {})
      };
    }),
  toggleMesh: () => set((state) => ({ showMesh: !state.showMesh })),
  toggleLandmarks: () =>
    set((state) => ({ showLandmarks: !state.showLandmarks })),
  toggleBoundingBox: () =>
    set((state) => ({ showBoundingBox: !state.showBoundingBox })),
  toggleMeasurements: () =>
    set((state) => ({ showMeasurements: !state.showMeasurements })),
  setShowMesh: (show) => set({ showMesh: show }),
  setShowLandmarks: (show) => set({ showLandmarks: show }),
  setShowBoundingBox: (show) => set({ showBoundingBox: show }),
  setShowMeasurements: (show) => set({ showMeasurements: show }),
  setShowFrontalDiagram: (show) => set({ showFrontalDiagram: show }),
  setShowProfileDiagram: (show) => set({ showProfileDiagram: show }),
  setShowHarmonyGuide: (show) => set({ showHarmonyGuide: show })
}));
