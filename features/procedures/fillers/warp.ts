import type { FaceLandmark } from "@/features/analysis/types";

import { FILLER_REGIONS } from "./regions";
import type { FillerProcedure, FillerWarpPoint } from "./types";

const MAX_PROCESSING_DIMENSION = 1024;

function smoothFalloff(distance: number, radius: number): number {
  if (distance >= radius) {
    return 0;
  }

  const t = 1 - distance / radius;
  return t * t * (3 - 2 * t);
}

function getFaceWidth(landmarks: FaceLandmark[]): number {
  const xs = landmarks.map((landmark) => landmark.x);
  return Math.max(...xs) - Math.min(...xs);
}

function getMidlineX(landmarks: FaceLandmark[]): number {
  const anchors = [1, 168, 6, 152];
  const sum = anchors.reduce((total, index) => total + (landmarks[index]?.x ?? 0), 0);
  return sum / anchors.length;
}

function getRegionCenters(
  landmarks: FaceLandmark[],
  regionId: keyof typeof FILLER_REGIONS
): Array<{ x: number; y: number; side: "left" | "right" | "center" }> {
  const config = FILLER_REGIONS[regionId];
  const points = config.landmarkIndices
    .map((index) => landmarks[index])
    .filter(Boolean);

  if (points.length === 0) {
    return [];
  }

  if (regionId === "temple" || regionId === "cheek" || regionId === "jaw") {
    const midline = getMidlineX(landmarks);
    const left = points.filter((point) => point.x < midline);
    const right = points.filter((point) => point.x >= midline);

    const clusters: Array<{
      x: number;
      y: number;
      side: "left" | "right" | "center";
    }> = [];

    if (left.length > 0) {
      clusters.push({
        x: left.reduce((sum, point) => sum + point.x, 0) / left.length,
        y: left.reduce((sum, point) => sum + point.y, 0) / left.length,
        side: "left"
      });
    }

    if (right.length > 0) {
      clusters.push({
        x: right.reduce((sum, point) => sum + point.x, 0) / right.length,
        y: right.reduce((sum, point) => sum + point.y, 0) / right.length,
        side: "right"
      });
    }

    return clusters;
  }

  return [
    {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
      side: "center"
    }
  ];
}

function buildWarpPoints(
  landmarks: FaceLandmark[],
  fillers: FillerProcedure[],
  imageWidth: number,
  imageHeight: number
): FillerWarpPoint[] {
  const faceWidth = getFaceWidth(landmarks);
  const points: FillerWarpPoint[] = [];

  for (const filler of fillers) {
    if (!filler.visible || filler.amount <= 0) {
      continue;
    }

    const config = FILLER_REGIONS[filler.regionId];
    const centers = getRegionCenters(landmarks, filler.regionId);

    for (const center of centers) {
      points.push({
        x: center.x * imageWidth,
        y: center.y * imageHeight,
        radius: config.radius * faceWidth * imageWidth,
        amount: (filler.amount / 100) * config.maxDisplacement,
        mode: config.mode,
        side: center.side
      });
    }
  }

  return points;
}

function getDisplacement(
  x: number,
  y: number,
  point: FillerWarpPoint,
  midlineX: number,
  mouthCenterY?: number
): { dx: number; dy: number } {
  const dx = x - point.x;
  const dy = y - point.y;
  const distance = Math.hypot(dx, dy);
  const influence = smoothFalloff(distance, point.radius) * point.amount;

  if (influence === 0) {
    return { dx: 0, dy: 0 };
  }

  switch (point.mode) {
    case "vertical":
      return { dx: 0, dy: influence };
    case "horizontal": {
      const direction = x < midlineX ? -1 : 1;
      if (point.side === "left") {
        return { dx: -influence, dy: 0 };
      }
      if (point.side === "right") {
        return { dx: influence, dy: 0 };
      }
      return { dx: direction * influence, dy: 0 };
    }
    case "lip-volume": {
      if (mouthCenterY === undefined) {
        return { dx: 0, dy: influence * 0.35 };
      }

      const verticalDirection = y < mouthCenterY ? -1 : 1;
      const horizontalDirection = x < point.x ? -1 : 1;
      return {
        dx: horizontalDirection * influence * 0.35,
        dy: verticalDirection * influence * 0.65
      };
    }
    case "radial":
    default: {
      if (distance < 0.001) {
        return { dx: 0, dy: 0 };
      }

      return {
        dx: (dx / distance) * influence,
        dy: (dy / distance) * influence
      };
    }
  }
}

function sampleBilinear(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number
): [number, number, number, number] {
  const clampedX = Math.min(width - 1, Math.max(0, x));
  const clampedY = Math.min(height - 1, Math.max(0, y));
  const x0 = Math.floor(clampedX);
  const y0 = Math.floor(clampedY);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const tx = clampedX - x0;
  const ty = clampedY - y0;

  const index = (px: number, py: number) => (py * width + px) * 4;
  const sample = (px: number, py: number) => {
    const offset = index(px, py);
    return [
      data[offset],
      data[offset + 1],
      data[offset + 2],
      data[offset + 3]
    ] as const;
  };

  const c00 = sample(x0, y0);
  const c10 = sample(x1, y0);
  const c01 = sample(x0, y1);
  const c11 = sample(x1, y1);

  const channel = (channelIndex: 0 | 1 | 2 | 3) => {
    const top =
      c00[channelIndex] * (1 - tx) + c10[channelIndex] * tx;
    const bottom =
      c01[channelIndex] * (1 - tx) + c11[channelIndex] * tx;
    return top * (1 - ty) + bottom * ty;
  };

  return [channel(0), channel(1), channel(2), channel(3)];
}

/**
 * @deprecated Use mesh-based FillerEngine via useFillerPreview when a reconstructed mesh is available.
 * Kept as fallback when 3D reconstruction has not completed.
 */
export function applyFillerSimulation(
  source: HTMLImageElement,
  landmarks: FaceLandmark[],
  fillers: FillerProcedure[]
): HTMLCanvasElement | null {
  const activeFillers = fillers.filter(
    (filler) => filler.visible && filler.amount > 0
  );

  if (activeFillers.length === 0) {
    return null;
  }

  const scale = Math.min(
    1,
    MAX_PROCESSING_DIMENSION / Math.max(source.naturalWidth, source.naturalHeight)
  );
  const width = Math.round(source.naturalWidth * scale);
  const height = Math.round(source.naturalHeight * scale);

  const sourceCanvas = document.createElement("canvas");
  sourceCanvas.width = width;
  sourceCanvas.height = height;
  const sourceContext = sourceCanvas.getContext("2d");

  if (!sourceContext) {
    return null;
  }

  sourceContext.drawImage(source, 0, 0, width, height);
  const sourceData = sourceContext.getImageData(0, 0, width, height);
  const output = sourceContext.createImageData(width, height);

  const warpPoints = buildWarpPoints(
    landmarks,
    activeFillers,
    width,
    height
  );
  const midlineX = getMidlineX(landmarks) * width;
  const mouthLandmarks = [13, 14, 17, 0, 61, 291]
    .map((index) => landmarks[index])
    .filter(Boolean);
  const mouthCenterY =
    mouthLandmarks.length > 0
      ? (mouthLandmarks.reduce((sum, landmark) => sum + landmark.y, 0) /
          mouthLandmarks.length) *
        height
      : undefined;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let displacementX = 0;
      let displacementY = 0;

      for (const point of warpPoints) {
        const displacement = getDisplacement(
          x,
          y,
          point,
          midlineX,
          mouthCenterY
        );
        displacementX += displacement.dx;
        displacementY += displacement.dy;
      }

      const [red, green, blue, alpha] = sampleBilinear(
        sourceData.data,
        width,
        height,
        x - displacementX,
        y - displacementY
      );

      const outputIndex = (y * width + x) * 4;
      output.data[outputIndex] = red;
      output.data[outputIndex + 1] = green;
      output.data[outputIndex + 2] = blue;
      output.data[outputIndex + 3] = alpha;
    }
  }

  const resultCanvas = document.createElement("canvas");
  resultCanvas.width = width;
  resultCanvas.height = height;
  const resultContext = resultCanvas.getContext("2d");

  if (!resultContext) {
    return null;
  }

  resultContext.putImageData(output, 0, 0);
  return resultCanvas;
}
