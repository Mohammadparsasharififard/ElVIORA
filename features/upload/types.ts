export type UploadStatus = "idle" | "processing" | "error";

export type PortraitView =
  | "front"
  | "left_oblique"
  | "right_oblique"
  | "left_profile"
  | "right_profile";

export const PORTRAIT_VIEWS: PortraitView[] = [
  "front",
  "left_oblique",
  "right_oblique",
  "left_profile",
  "right_profile"
];

export const PORTRAIT_VIEW_LABELS: Record<PortraitView, string> = {
  front: "Front (0°)",
  left_oblique: "Left Oblique (45°)",
  right_oblique: "Right Oblique (45°)",
  left_profile: "Left Profile (90°)",
  right_profile: "Right Profile (90°)"
};

export type PatientCaptureSet = Record<PortraitView, PortraitImage | null>;

export function createEmptyCaptureSet(): PatientCaptureSet {
  return {
    front: null,
    left_oblique: null,
    right_oblique: null,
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
