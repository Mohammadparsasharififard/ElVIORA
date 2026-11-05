import {
  ACCEPTED_EXTENSIONS,
  ACCEPTED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_IMAGE_DIMENSION,
  MIN_IMAGE_DIMENSION
} from "./constants";
import type { ImageDimensions, ValidationResult } from "./types";

function hasAcceptedExtension(fileName: string): boolean {
  const lowerName = fileName.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((extension) => lowerName.endsWith(extension));
}

export function validateImageFile(file: File): ValidationResult {
  const mimeAllowed = ACCEPTED_MIME_TYPES.includes(
    file.type as (typeof ACCEPTED_MIME_TYPES)[number]
  );

  if (!mimeAllowed && !hasAcceptedExtension(file.name)) {
    return {
      valid: false,
      error: "Please upload a JPG, PNG, or WebP portrait image."
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: "The selected file is empty."
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: "Image must be 15 MB or smaller before processing."
    };
  }

  return { valid: true };
}

export function validateImageDimensions(
  dimensions: ImageDimensions
): ValidationResult {
  const { width, height } = dimensions;

  if (width < MIN_IMAGE_DIMENSION || height < MIN_IMAGE_DIMENSION) {
    return {
      valid: false,
      error: `Portrait must be at least ${MIN_IMAGE_DIMENSION}px on each side for reliable facial analysis.`
    };
  }

  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
    return {
      valid: false,
      error: `Image dimensions cannot exceed ${MAX_IMAGE_DIMENSION}px.`
    };
  }

  return { valid: true };
}

export async function loadImageFromFile(file: File | Blob): Promise<{
  image: HTMLImageElement;
  dimensions: ImageDimensions;
}> {
  const url = URL.createObjectURL(file);

  try {
    const image = await loadImageElement(url);
    return {
      image,
      dimensions: {
        width: image.naturalWidth,
        height: image.naturalHeight
      }
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Unable to read the image file."));
    image.src = url;
  });
}
