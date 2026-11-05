import type { FittedImageLayout } from "@/features/upload/image-layout";

import type {
  DocumentPoint,
  FaceBoundingBox,
  FaceLandmark
} from "./types";

const BOUNDING_BOX_PADDING = 0.02;

export function mapLandmarkToDocument(
  landmark: FaceLandmark,
  layout: FittedImageLayout
): DocumentPoint {
  return {
    x: layout.x + landmark.x * layout.width,
    y: layout.y + landmark.y * layout.height
  };
}

export function mapLandmarksToDocument(
  landmarks: FaceLandmark[],
  layout: FittedImageLayout
): DocumentPoint[] {
  return landmarks.map((landmark) => mapLandmarkToDocument(landmark, layout));
}

export function computeBoundingBox(landmarks: FaceLandmark[]): FaceBoundingBox {
  const xs = landmarks.map((landmark) => landmark.x);
  const ys = landmarks.map((landmark) => landmark.y);

  const minX = Math.max(0, Math.min(...xs) - BOUNDING_BOX_PADDING);
  const minY = Math.max(0, Math.min(...ys) - BOUNDING_BOX_PADDING);
  const maxX = Math.min(1, Math.max(...xs) + BOUNDING_BOX_PADDING);
  const maxY = Math.min(1, Math.max(...ys) + BOUNDING_BOX_PADDING);

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY
  };
}

export function mapBoundingBoxToDocument(
  boundingBox: FaceBoundingBox,
  layout: FittedImageLayout
): { x: number; y: number; width: number; height: number } {
  return {
    x: layout.x + boundingBox.x * layout.width,
    y: layout.y + boundingBox.y * layout.height,
    width: boundingBox.width * layout.width,
    height: boundingBox.height * layout.height
  };
}

/** MediaPipe landmarks are normalized 0–1 relative to image dimensions. */
export function landmarkToPixel(
  landmark: FaceLandmark,
  imageWidth: number,
  imageHeight: number
): { x: number; y: number } {
  return {
    x: landmark.x * imageWidth,
    y: landmark.y * imageHeight
  };
}

export function landmarkToUV(landmark: FaceLandmark): { u: number; v: number } {
  return { u: landmark.x, v: landmark.y };
}

export function getFaceBBoxPixels(
  landmarks: FaceLandmark[],
  imageWidth: number,
  imageHeight: number
) {
  const xs = landmarks.map((landmark) => landmark.x * imageWidth);
  const ys = landmarks.map((landmark) => landmark.y * imageHeight);

  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys)
  };
}
