import { compressImage } from "./compression";
import type { PortraitImage } from "./types";
import {
  loadImageFromFile,
  validateImageDimensions,
  validateImageFile
} from "./validation";

export async function processPortraitUpload(
  file: File | Blob,
  fileName: string
): Promise<PortraitImage> {
  if (file instanceof File) {
    const fileValidation = validateImageFile(file);
    if (!fileValidation.valid) {
      throw new Error(fileValidation.error);
    }
  }

  const { image, dimensions } = await loadImageFromFile(file);
  const dimensionValidation = validateImageDimensions(dimensions);

  if (!dimensionValidation.valid) {
    throw new Error(dimensionValidation.error);
  }

  const compressed = await compressImage(image, file.size);

  return {
    url: compressed.url,
    width: compressed.width,
    height: compressed.height,
    fileName,
    mimeType: compressed.mimeType,
    originalSize: compressed.originalSize,
    compressedSize: compressed.compressedSize
  };
}
