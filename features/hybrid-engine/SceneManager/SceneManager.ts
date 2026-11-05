import type { EngineContext, LandmarkSyncData, WorkspaceMode } from "../core/types";
import type { IRenderer2D } from "../Renderer2D/IRenderer2D";
import type { IRenderer3D } from "../Renderer3D/IRenderer3D";
import type { ISceneManager } from "./ISceneManager";

export class SceneManager implements ISceneManager {
  readonly name = "SceneManager";

  private initialized = false;
  private mode: WorkspaceMode = "2d";
  private landmarkSync: LandmarkSyncData | null = null;
  private syncListeners = new Set<(data: LandmarkSyncData) => void>();

  constructor(
    private readonly renderer2d: IRenderer2D,
    private readonly renderer3d: IRenderer3D
  ) {}

  async init(_context: EngineContext): Promise<void> {
    this.initialized = true;
  }

  dispose(): void {
    this.syncListeners.clear();
    this.landmarkSync = null;
    this.initialized = false;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  setMode(mode: WorkspaceMode): void {
    this.mode = mode;
  }

  getMode(): WorkspaceMode {
    return this.mode;
  }

  getActiveRenderer(): IRenderer2D | IRenderer3D {
    return this.mode === "2d" ? this.renderer2d : this.renderer3d;
  }

  publishLandmarkSync(data: LandmarkSyncData): void {
    this.landmarkSync = data;
    this.syncListeners.forEach((listener) => listener(data));
  }

  getLandmarkSync(): LandmarkSyncData | null {
    return this.landmarkSync;
  }

  onLandmarkSync(callback: (data: LandmarkSyncData) => void): () => void {
    this.syncListeners.add(callback);
    return () => this.syncListeners.delete(callback);
  }
}
