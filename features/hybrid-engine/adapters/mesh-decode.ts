import type { FaceMeshData, HeroCamera } from "../core/types";

export type ReconstructionSource =
  | "flame_multiview"
  | "flame_preview"
  | "photogrammetry"
  | "procedural";

export interface ReconstructionViewReport {
  label: string;
  yawDeg: number;
  errorPx: number;
  coverage: number;
}

export interface ReconstructionApiResponse {
  vertices: string;
  uvs: string;
  indices: string;
  texture: string;
  sourceIndex?: string;
  normalMap?: string;
  roughnessMap?: string;
  aoMap?: string;
  wrinkleMap?: string;
  heroPhoto?: string;
  heroCamera?: HeroCamera;
  mmPerUnit?: number;
  vertexCount?: number;
  source?: string;
  reasons?: string[];
  atlasSize?: number;
  textureCoverage?: number;
  landmarkErrorPx?: number;
  coverageDeg?: number;
  viewCount?: number;
  views?: ReconstructionViewReport[];
  captureWarnings?: string[];
  fitError?: string;
}

export interface ReconstructionQuality {
  atlasSize?: number;
  textureCoverage?: number;
  landmarkErrorPx?: number;
  coverageDeg?: number;
  viewCount?: number;
  views?: ReconstructionViewReport[];
  captureWarnings: string[];
}

export interface DecodedReconstructionResult {
  mesh: FaceMeshData;
  source: ReconstructionSource;
  vertexCount: number;
  quality: ReconstructionQuality;
}

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function decodeFloat32Array(base64: string): Float32Array {
  return new Float32Array(decodeBase64ToArrayBuffer(base64));
}

export function decodeUint32Array(base64: string): Uint32Array {
  return new Uint32Array(decodeBase64ToArrayBuffer(base64));
}

export async function decodeTextureImage(
  encoded: string
): Promise<HTMLImageElement> {
  const image = new Image();
  // The service sends data URLs so each map carries its own MIME type: JPEG for
  // the photographic atlas and hero photo, PNG where banding would show.
  image.src = encoded.startsWith("data:")
    ? encoded
    : `data:image/png;base64,${encoded}`;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () =>
      reject(new Error("Failed to decode reconstruction texture."));
  });
  return image;
}

function normalizeSource(source?: string): ReconstructionSource {
  if (source === "flame_multiview") return "flame_multiview";
  if (source === "flame_preview") return "flame_preview";
  if (source === "photogrammetry") return "photogrammetry";
  return "procedural";
}

export async function apiResponseToFaceMeshData(
  response: ReconstructionApiResponse
): Promise<DecodedReconstructionResult> {
  const vertices = decodeFloat32Array(response.vertices);
  const uvs = decodeFloat32Array(response.uvs);
  const indices = decodeUint32Array(response.indices);
  const texture = await decodeTextureImage(response.texture);
  const vertexCount = response.vertexCount ?? vertices.length / 3;
  const source = normalizeSource(response.source);

  const mesh: FaceMeshData = {
    vertices,
    uvs,
    indices,
    texture
  };

  if (response.sourceIndex) {
    mesh.sourceIndex = decodeUint32Array(response.sourceIndex);
  }
  if (response.mmPerUnit) {
    mesh.mmPerUnit = response.mmPerUnit;
  }
  if (response.heroCamera) {
    mesh.heroCamera = response.heroCamera;
  }

  const [normalMap, roughnessMap, aoMap, wrinkleMap, heroPhoto] =
    await Promise.all([
      response.normalMap ? decodeTextureImage(response.normalMap) : null,
      response.roughnessMap ? decodeTextureImage(response.roughnessMap) : null,
      response.aoMap ? decodeTextureImage(response.aoMap) : null,
      response.wrinkleMap ? decodeTextureImage(response.wrinkleMap) : null,
      response.heroPhoto ? decodeTextureImage(response.heroPhoto) : null
    ]);

  if (normalMap) mesh.normalMap = normalMap;
  if (roughnessMap) mesh.roughnessMap = roughnessMap;
  if (aoMap) mesh.aoMap = aoMap;
  if (wrinkleMap) mesh.wrinkleMap = wrinkleMap;
  if (heroPhoto) mesh.heroPhoto = heroPhoto;

  return {
    mesh,
    source,
    vertexCount,
    quality: {
      atlasSize: response.atlasSize,
      textureCoverage: response.textureCoverage,
      landmarkErrorPx: response.landmarkErrorPx,
      coverageDeg: response.coverageDeg,
      viewCount: response.viewCount,
      views: response.views,
      captureWarnings: response.captureWarnings ?? []
    }
  };
}
