import type { IEngine } from "../core/IEngine";
import type { FaceMeshData, RendererSize } from "../core/types";

export interface IRenderer3D extends IEngine {
  mount(container: HTMLElement): void;
  unmount(): void;
  resize(size: RendererSize): void;
  setMesh(mesh: FaceMeshData | null): void;
  setWireframe(enabled: boolean): void;
  render(): void;
}
