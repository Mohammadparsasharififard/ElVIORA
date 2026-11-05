import type { CameraProjection, EngineContext } from "../core/types";
import type { ICameraController } from "./ICameraController";

export class CameraController implements ICameraController {
  readonly name = "CameraController";

  private initialized = false;
  private projection: CameraProjection = "perspective";

  async init(_context: EngineContext): Promise<void> {
    this.initialized = true;
  }

  dispose(): void {
    this.initialized = false;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  setProjection(projection: CameraProjection): void {
    this.projection = projection;
  }

  getProjection(): CameraProjection {
    return this.projection;
  }

  orbit(_deltaX: number, _deltaY: number): void {
    // Implemented in Phase 8B
  }

  pan(_deltaX: number, _deltaY: number): void {
    // Implemented in Phase 8B
  }

  zoom(_delta: number): void {
    // Implemented in Phase 8B
  }

  reset(): void {
    this.projection = "perspective";
  }
}
