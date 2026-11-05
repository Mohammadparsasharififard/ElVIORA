import type { EngineContext } from "./types";

export interface IEngine {
  readonly name: string;
  init(context: EngineContext): Promise<void>;
  dispose(): void;
  isInitialized(): boolean;
}
