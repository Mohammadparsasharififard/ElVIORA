import type { IEngine } from "../core/IEngine";
import type { FaceMeshData } from "../core/types";

export interface IMeshEngine extends IEngine {
  loadMesh(mesh: FaceMeshData): void;
  getMesh(): FaceMeshData | null;
  getVertices(): Float32Array | null;
  updateVertices(vertices: Float32Array): void;
  reset(): void;
}
