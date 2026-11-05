import type { IEngine } from "../core/IEngine";

export interface ILightingEngine extends IEngine {
  setHdriEnabled(enabled: boolean): void;
  setStudioLighting(enabled: boolean): void;
  isHdriEnabled(): boolean;
}
