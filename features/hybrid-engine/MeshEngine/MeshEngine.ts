import type { EngineContext, FaceMeshData } from "../core/types";
import type { IMeshEngine } from "./IMeshEngine";

export class MeshEngine implements IMeshEngine {
  readonly name = "MeshEngine";

  private initialized = false;
  private mesh: FaceMeshData | null = null;

  async init(_context: EngineContext): Promise<void> {
    this.initialized = true;
  }

  dispose(): void {
    this.mesh = null;
    this.initialized = false;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  loadMesh(mesh: FaceMeshData): void {
    this.mesh = mesh;
  }

  getMesh(): FaceMeshData | null {
    return this.mesh;
  }

  getVertices(): Float32Array | null {
    return this.mesh?.vertices ?? null;
  }

  updateVertices(vertices: Float32Array): void {
    if (!this.mesh) {
      return;
    }

    this.mesh = { ...this.mesh, vertices };
  }

  reset(): void {
    this.mesh = null;
  }
}
