import type { ReconstructionInput, ReconstructionResult } from "../core/types";
import type { IReconstructionAdapter } from "./IReconstructionAdapter";
import {
  apiResponseToFaceMeshData,
  type ReconstructionApiResponse
} from "./mesh-decode";

// Fast-tier still fit can take ~30–90s cold; leave headroom past the old 120s abort.
const RECONSTRUCT_TIMEOUT_MS = 180_000;

async function imageToBlob(
  image: HTMLImageElement | HTMLCanvasElement
): Promise<Blob> {
  if (image instanceof HTMLCanvasElement) {
    const blob = await new Promise<Blob | null>((resolve) => {
      image.toBlob(resolve, "image/jpeg", 0.92);
    });
    if (!blob) {
      throw new Error("Failed to encode image for reconstruction.");
    }
    return blob;
  }

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth || image.width;
  canvas.height = image.naturalHeight || image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to prepare image for reconstruction.");
  }
  ctx.drawImage(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", 0.92);
  });
  if (!blob) {
    throw new Error("Failed to encode image for reconstruction.");
  }
  return blob;
}

export class DecaReconstructionAdapter implements IReconstructionAdapter {
  readonly name = "DecaReconstructionAdapter";

  constructor(private readonly endpoint = "/api/reconstruct") {}

  async reconstruct(
    input: ReconstructionInput
  ): Promise<ReconstructionResult | null> {
    const formData = new FormData();
    formData.append("front", await imageToBlob(input.image), "front.jpg");

    const views = input.views ?? {};
    if (views.left_profile?.image) {
      formData.append(
        "left_profile",
        await imageToBlob(views.left_profile.image),
        "left_profile.jpg"
      );
    }
    if (views.right_profile?.image) {
      formData.append(
        "right_profile",
        await imageToBlob(views.right_profile.image),
        "right_profile.jpg"
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), RECONSTRUCT_TIMEOUT_MS);

    try {
      const response = await fetch(this.endpoint, {
        method: "POST",
        body: formData,
        signal: controller.signal
      });

      if (response.ok) {
        const payload = (await response.json()) as ReconstructionApiResponse;
        const decoded = await apiResponseToFaceMeshData(payload);

        return {
          mesh: decoded.mesh,
          source: decoded.source,
          vertexCount: decoded.vertexCount,
          sourceImageUrl:
            input.image instanceof HTMLCanvasElement
              ? input.image.toDataURL()
              : input.image.src,
          reconstructedAt: Date.now()
        };
      }
    } catch {
      // Remote API unavailable, fallback to client FLAME reconstruction
    } finally {
      clearTimeout(timeout);
    }

    const { ProceduralFaceWrapper } = await import("./ProceduralFaceWrapper");
    const fallback = new ProceduralFaceWrapper();
    return fallback.reconstruct(input);
  }
}
