export const ACCEPTED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp"
] as const;

export const ACCEPTED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
export const MIN_IMAGE_DIMENSION = 400;
export const MAX_IMAGE_DIMENSION = 8000;
export const MAX_OUTPUT_DIMENSION = 2048;
export const COMPRESSION_QUALITY = 0.85;
export const TARGET_MAX_BYTES = 2 * 1024 * 1024;

export const ACCEPT_ATTRIBUTE = ACCEPTED_MIME_TYPES.join(",");
