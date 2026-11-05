export function getReconstructionApiUrl(): string | null {
  const url = process.env.RECONSTRUCTION_API_URL;
  return url && url.length > 0 ? url : null;
}

export function isReconstructionApiConfigured(): boolean {
  return getReconstructionApiUrl() !== null;
}
