import {
  COMPRESSION_QUALITY,
  MAX_OUTPUT_DIMENSION,
  TARGET_MAX_BYTES
} from "./constants";
import type { CompressedImageResult } from "./types";

function getOutputDimensions(
  width: number,
  height: number
): { width: number; height: number } {
  const longestEdge = Math.max(width, height);

  if (longestEdge <= MAX_OUTPUT_DIMENSION) {
    return { width, height };
  }

  const scale = MAX_OUTPUT_DIMENSION / longestEdge;
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale)
  };
}

async function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Image compression failed."));
          return;
        }

        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

async function compressCanvas(
  canvas: HTMLCanvasElement,
  mimeType: string,
  originalSize: number
): Promise<CompressedImageResult> {
  let quality = COMPRESSION_QUALITY;
  let blob = await canvasToBlob(canvas, mimeType, quality);

  while (blob.size > TARGET_MAX_BYTES && quality > 0.45) {
    quality -= 0.08;
    blob = await canvasToBlob(canvas, mimeType, quality);
  }

  return {
    blob,
    url: URL.createObjectURL(blob),
    width: canvas.width,
    height: canvas.height,
    originalSize,
    compressedSize: blob.size,
    mimeType
  };
}

export async function compressImage(
  image: HTMLImageElement,
  originalSize: number
): Promise<CompressedImageResult> {
  const outputDimensions = getOutputDimensions(
    image.naturalWidth,
    image.naturalHeight
  );

  const canvas = document.createElement("canvas");
  canvas.width = outputDimensions.width;
  canvas.height = outputDimensions.height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Unable to initialize image compression.");
  }

  context.drawImage(image, 0, 0, outputDimensions.width, outputDimensions.height);

  const supportsWebp =
    canvas.toDataURL("image/webp").startsWith("data:image/webp");

  const mimeType = supportsWebp ? "image/webp" : "image/jpeg";
  return compressCanvas(canvas, mimeType, originalSize);
}
