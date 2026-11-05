import type { IEngine } from "../core/IEngine";
import type { RendererSize } from "../core/types";

export interface IRenderer2D extends IEngine {
  mount(container: HTMLElement): void;
  unmount(): void;
  resize(size: RendererSize): void;
  render(): void;
}
