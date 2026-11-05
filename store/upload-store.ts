import { create } from "zustand";

import { processPortraitUpload } from "@/features/upload/process-portrait";
import type { OrbitCoverage } from "@/features/upload/OrbitHeadSchematic";
import type {
  PatientCaptureSet,
  PortraitImage,
  PortraitView,
  UploadStatus
} from "@/features/upload/types";
import { createEmptyCaptureSet } from "@/features/upload/types";
import { useAnalysisStore } from "@/store/analysis-store";
import { useFillersStore } from "@/store/fillers-store";

export interface OrbitVideoAsset {
  blob: Blob;
  url: string;
  fileName: string;
  size: number;
  createdAt: number;
}

export interface OrbitCaptureQuality {
  coverage: OrbitCoverage;
  filledYawBuckets: number[];
  capturedAt: number;
}

export type OrbitCaptureMode = "facial" | "full360";

interface UploadState {
  portrait: PortraitImage | null;
  captureSet: PatientCaptureSet;
  orbitVideo: OrbitVideoAsset | null;
  orbitCaptureQuality: OrbitCaptureQuality | null;
  orbitCaptureMode: OrbitCaptureMode;
  status: UploadStatus;
  error: string | null;
  isDragActive: boolean;
  isCameraOpen: boolean;
  isGuidedWizardOpen: boolean;
  guidedWizardTargetView: PortraitView | null;
  setDragActive: (active: boolean) => void;
  setCameraOpen: (open: boolean) => void;
  setGuidedWizardOpen: (open: boolean) => void;
  setGuidedWizardTargetView: (view: PortraitView | null) => void;
  uploadFile: (file: File, view?: PortraitView) => Promise<void>;
  uploadBlob: (blob: Blob, fileName: string, view?: PortraitView) => Promise<void>;
  setOrbitVideo: (blob: Blob, fileName: string) => void;
  setOrbitCaptureQuality: (quality: OrbitCaptureQuality | null) => void;
  setOrbitCaptureMode: (mode: OrbitCaptureMode) => void;
  clearOrbitVideo: () => void;
  setCaptureView: (view: PortraitView, portrait: PortraitImage | null) => void;
  clearCaptureView: (view: PortraitView) => void;
  clearPortrait: () => void;
  clearError: () => void;
}

function revokePortraitUrl(portrait: PortraitImage | null) {
  if (portrait?.url) {
    URL.revokeObjectURL(portrait.url);
  }
}

function revokeCaptureSet(captureSet: PatientCaptureSet) {
  (Object.keys(captureSet) as PortraitView[]).forEach((view) => {
    revokePortraitUrl(captureSet[view]);
  });
}

async function runUpload(
  set: (
    partial:
      | Partial<UploadState>
      | ((state: UploadState) => Partial<UploadState>)
  ) => void,
  get: () => UploadState,
  file: File | Blob,
  fileName: string,
  view: PortraitView = "front"
) {
  set({ status: "processing", error: null });

  try {
    const portrait = await processPortraitUpload(file, fileName);
    const captureSet = { ...get().captureSet, [view]: portrait };

    if (view !== "front") {
      revokePortraitUrl(get().captureSet[view]);
    } else {
      revokePortraitUrl(get().portrait);
    }

    set({
      captureSet,
      portrait: captureSet.front,
      status: "idle",
      error: null
    });
  } catch (error) {
    set({
      status: "error",
      error:
        error instanceof Error
          ? error.message
          : "Unable to process the portrait image."
    });
  }
}

export const useUploadStore = create<UploadState>((set, get) => ({
  portrait: null,
  captureSet: createEmptyCaptureSet(),
  orbitVideo: null,
  orbitCaptureQuality: null,
  orbitCaptureMode: "facial",
  status: "idle",
  error: null,
  isDragActive: false,
  isCameraOpen: false,
  isGuidedWizardOpen: false,
  guidedWizardTargetView: null,
  setDragActive: (active) => set({ isDragActive: active }),
  setCameraOpen: (open) => set({ isCameraOpen: open }),
  setGuidedWizardOpen: (open) => set({ isGuidedWizardOpen: open }),
  setGuidedWizardTargetView: (view) => set({ guidedWizardTargetView: view }),
  uploadFile: async (file, view = "front") => {
    await runUpload(set, get, file, file.name, view);
  },
  uploadBlob: async (blob, fileName, view = "front") => {
    await runUpload(set, get, blob, fileName, view);
  },
  setOrbitVideo: (blob, fileName) => {
    const previous = get().orbitVideo;
    if (previous?.url) {
      URL.revokeObjectURL(previous.url);
    }
    set({
      orbitVideo: {
        blob,
        url: URL.createObjectURL(blob),
        fileName,
        size: blob.size,
        createdAt: Date.now()
      }
    });
  },
  setOrbitCaptureQuality: (quality) => set({ orbitCaptureQuality: quality }),
  setOrbitCaptureMode: (mode) => set({ orbitCaptureMode: mode }),
  clearOrbitVideo: () => {
    const previous = get().orbitVideo;
    if (previous?.url) {
      URL.revokeObjectURL(previous.url);
    }
    set({ orbitVideo: null, orbitCaptureQuality: null });
  },
  setCaptureView: (view, portrait) => {
    const previous = get().captureSet[view];
    revokePortraitUrl(previous);

    const captureSet = { ...get().captureSet, [view]: portrait };
    set({
      captureSet,
      portrait: captureSet.front
    });
  },
  clearCaptureView: (view) => {
    revokePortraitUrl(get().captureSet[view]);
    const captureSet = { ...get().captureSet, [view]: null };
    set({
      captureSet,
      portrait: captureSet.front
    });
    useAnalysisStore.getState().clearViewAnalysis(view);
  },
  clearPortrait: () => {
    revokeCaptureSet(get().captureSet);
    const previous = get().orbitVideo;
    if (previous?.url) {
      URL.revokeObjectURL(previous.url);
    }
    useAnalysisStore.getState().clearAnalysis();
    useFillersStore.getState().clearFillers();
    set({
      portrait: null,
      captureSet: createEmptyCaptureSet(),
      orbitVideo: null,
      orbitCaptureQuality: null,
      status: "idle",
      error: null
    });
  },
  clearError: () => set({ error: null, status: "idle" })
}));
