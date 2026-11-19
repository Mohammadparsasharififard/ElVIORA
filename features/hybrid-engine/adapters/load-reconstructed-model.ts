import { apiResponseToFaceMeshData, type ReconstructionApiResponse } from "./mesh-decode";
import { getEngineRegistry } from "@/lib/engine-registry";
import { useHybridStore } from "@/store/hybrid-store";
import { usePatientStore } from "@/store/patient-store";
import { useUploadStore } from "@/store/upload-store";

export async function loadReconstructedModel(
  jobId = "f728beb9-2faf-4061-94d3-81d7fa9a83fd"
): Promise<boolean> {
  const {
    setReconstructedMesh,
    setReconstructionSource,
    setReconstructionVertexCount,
    setReconstructionWarning,
    setReconstructionProgress,
    setReconstructionStage,
    setReconstructionQuality,
    setMode,
    resetCamera
  } = useHybridStore.getState();

  setReconstructionStage("applying");
  setReconstructionProgress(0.95);
  setReconstructionWarning("Loading reconstructed 3D facial model…");

  let resultPayload: ReconstructionApiResponse | null = null;

  // 1. Try to fetch from API route
  try {
    const res = await fetch(`/api/reconstruct/jobs/${jobId}?include=result`, {
      cache: "no-store",
      signal: AbortSignal.timeout(30_000)
    });
    if (res.ok) {
      const data = await res.json();
      if (data.result) {
        resultPayload = data.result as ReconstructionApiResponse;
      }
    }
  } catch (err) {
    console.warn("[loadReconstructedModel] Proxy fetch failed, attempting static asset fallback:", err);
  }

  // 2. Static asset fallback
  if (!resultPayload) {
    try {
      const res = await fetch("/models/reconstructed/reconstruction_result.json", {
        cache: "no-store"
      });
      if (res.ok) {
        const data = await res.json();
        if (data.result) {
          resultPayload = data.result as ReconstructionApiResponse;
        }
      }
    } catch (err) {
      console.error("[loadReconstructedModel] Static asset fetch failed:", err);
    }
  }

  if (!resultPayload) {
    setReconstructionStage("failed");
    setReconstructionProgress(null);
    setReconstructionWarning("Failed to load 3D reconstruction payload.");
    return false;
  }

  try {
    const decoded = await apiResponseToFaceMeshData(resultPayload);

    // Provide a front portrait if one is not already loaded
    const uploadStore = useUploadStore.getState();
    if (!uploadStore.portrait) {
      try {
        const portraitRes = await fetch("/models/reconstructed/hero_photo.jpg");
        if (portraitRes.ok) {
          const blob = await portraitRes.blob();
          await uploadStore.uploadBlob(blob, "reconstructed-hero.jpg", "front");
        }
      } catch {
        // non-fatal
      }
    }

    const registry = getEngineRegistry();
    registry.mesh.loadMesh(decoded.mesh);
    setReconstructedMesh({ ...decoded.mesh });
    usePatientStore.getState().setBaselineMesh(decoded.mesh);
    setReconstructionSource(decoded.source);
    setReconstructionVertexCount(decoded.vertexCount);
    setReconstructionWarning(null);
    setReconstructionQuality(decoded.quality);
    setReconstructionProgress(null);
    setReconstructionStage(null);
    setMode("3d");
    resetCamera();

    return true;
  } catch (err) {
    console.error("[loadReconstructedModel] Error decoding/applying mesh:", err);
    setReconstructionStage("failed");
    setReconstructionProgress(null);
    setReconstructionWarning(
      err instanceof Error ? err.message : "Failed to apply 3D mesh"
    );
    return false;
  }
}
