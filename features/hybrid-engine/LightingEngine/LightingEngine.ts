import type { EngineContext } from "../core/types";
import type { ILightingEngine } from "./ILightingEngine";

export class LightingEngine implements ILightingEngine {
  readonly name = "LightingEngine";

  private initialized = false;
  private hdriEnabled = true;
  private studioLighting = true;

  async init(_context: EngineContext): Promise<void> {
    this.initialized = true;
  }

  dispose(): void {
    this.initialized = false;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  setHdriEnabled(enabled: boolean): void {
    this.hdriEnabled = enabled;
  }

  setStudioLighting(enabled: boolean): void {
    this.studioLighting = enabled;
  }

  isHdriEnabled(): boolean {
    return this.hdriEnabled;
  }

  isStudioLightingEnabled(): boolean {
    return this.studioLighting;
  }
}
