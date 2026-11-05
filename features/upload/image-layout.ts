import type { Size } from "@/features/editor/canvas/types";

export interface FittedImageLayout {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function fitImageToDocument(
  imageSize: Size,
  documentSize: Size
): FittedImageLayout {
  const scale = Math.min(
    documentSize.width / imageSize.width,
    documentSize.height / imageSize.height
  );

  const width = imageSize.width * scale;
  const height = imageSize.height * scale;

  return {
    x: (documentSize.width - width) / 2,
    y: (documentSize.height - height) / 2,
    width,
    height
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
