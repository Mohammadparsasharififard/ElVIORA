import { DecaReconstructionAdapter } from "@/features/hybrid-engine/adapters/DecaReconstructionAdapter";
import { ProceduralFaceWrapper } from "@/features/hybrid-engine/adapters/ProceduralFaceWrapper";
import type { IReconstructionAdapter } from "@/features/hybrid-engine/adapters/IReconstructionAdapter";

let cachedAdapter: IReconstructionAdapter | null = null;
let useRemoteApi = true;

/**
 * Browser always prefers DecaReconstructionAdapter, which POSTs to the
 * Next.js BFF at /api/reconstruct. RECONSTRUCTION_API_URL is server-only
 * (read by app/api/reconstruct/route.ts) and must not gate the client adapter.
 */
export function getReconstructionAdapter(): IReconstructionAdapter {
  if (!cachedAdapter) {
    cachedAdapter = new DecaReconstructionAdapter();
    useRemoteApi = true;
  }
  return cachedAdapter;
}

export function setReconstructionAdapter(adapter: IReconstructionAdapter): void {
  cachedAdapter = adapter;
  useRemoteApi = adapter.name === "DecaReconstructionAdapter";
}

export function bootstrapReconstructionAdapter(): IReconstructionAdapter {
  useRemoteApi = true;
  cachedAdapter = new DecaReconstructionAdapter();
  return cachedAdapter;
}

export function fallbackToProceduralAdapter(): IReconstructionAdapter {
  useRemoteApi = false;
  cachedAdapter = new ProceduralFaceWrapper();
  return cachedAdapter;
}

export function isUsingRemoteReconstruction(): boolean {
  return useRemoteApi;
}
