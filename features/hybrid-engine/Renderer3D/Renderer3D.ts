import type { ThreeSceneManagerApi } from "./ThreeSceneManager";
import type { EngineContext, FaceMeshData, RendererSize } from "../core/types";
import type { IRenderer3D } from "./IRenderer3D";

export class Renderer3D implements IRenderer3D {
  readonly name = "Renderer3D";

  private initialized = false;
  private wireframe = false;
  private sceneManager: ThreeSceneManagerApi | null = null;
  private mesh: FaceMeshData | null = null;

  async init(_context: EngineContext): Promise<void> {
    this.initialized = true;
  }

  dispose(): void {
    this.unmount();
    this.initialized = false;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  mount(container: HTMLElement): void {
    void this.initScene(container);
  }

  private async initScene(container: HTMLElement): Promise<void> {
    const { createThreeSceneManager } = await import("./ThreeSceneManager");
    this.sceneManager = await createThreeSceneManager();
    this.sceneManager.mount(container);
    this.sceneManager.setPlaceholderMesh();

    if (this.mesh) {
      this.sceneManager.setMesh(this.mesh);
    }

    this.sceneManager.setWireframe(this.wireframe);
  }

  unmount(): void {
    this.sceneManager?.dispose();
    this.sceneManager = null;
  }

  resize(size: RendererSize): void {
    this.sceneManager?.resize(size.width, size.height);
  }

  setMesh(mesh: FaceMeshData | null): void {
    this.mesh = mesh;
    if (mesh) {
      this.sceneManager?.setMesh(mesh);
    } else {
      this.sceneManager?.setPlaceholderMesh();
    }
  }

  setWireframe(enabled: boolean): void {
    this.wireframe = enabled;
    this.sceneManager?.setWireframe(enabled);
  }

  getWireframe(): boolean {
    return this.wireframe;
  }

  getSceneManager(): ThreeSceneManagerApi | null {
    return this.sceneManager;
  }

  render(): void {
    this.sceneManager?.render();
  }
}
