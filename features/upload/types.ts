export type UploadStatus = "idle" | "processing" | "error";

export type PortraitView = "front" | "left_profile" | "right_profile";

export const PORTRAIT_VIEWS: PortraitView[] = [
  "front",
  "left_profile",
  "right_profile"
];

export const PORTRAIT_VIEW_LABELS: Record<PortraitView, string> = {
  front: "Front",
  left_profile: "Left profile",
  right_profile: "Right profile"
};

export type PatientCaptureSet = Record<PortraitView, PortraitImage | null>;

export function createEmptyCaptureSet(): PatientCaptureSet {
  return {
    front: null,
    left_profile: null,
    right_profile: null
  };
}

export interface PortraitImage {
  url: string;
  width: number;
  height: number;
  fileName: string;
  mimeType: string;
  originalSize: number;
  compressedSize: number;
}

export interface CompressedImageResult {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  originalSize: number;
  compressedSize: number;
  mimeType: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export interface ImageDimensions {
  width: number;
  height: number;
}
