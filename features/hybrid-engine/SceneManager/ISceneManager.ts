import type { IEngine } from "../core/IEngine";
import type { LandmarkSyncData, WorkspaceMode } from "../core/types";
import type { IRenderer2D } from "../Renderer2D/IRenderer2D";
import type { IRenderer3D } from "../Renderer3D/IRenderer3D";

export interface ISceneManager extends IEngine {
  setMode(mode: WorkspaceMode): void;
  getMode(): WorkspaceMode;
  getActiveRenderer(): IRenderer2D | IRenderer3D;
  publishLandmarkSync(data: LandmarkSyncData): void;
  getLandmarkSync(): LandmarkSyncData | null;
  onLandmarkSync(callback: (data: LandmarkSyncData) => void): () => void;
}
