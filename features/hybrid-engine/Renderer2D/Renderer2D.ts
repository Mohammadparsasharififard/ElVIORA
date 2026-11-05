import type { EngineContext, RendererSize } from "../core/types";
import type { IRenderer2D } from "./IRenderer2D";

export class Renderer2D implements IRenderer2D {
  readonly name = "Renderer2D";

  private initialized = false;
  private container: HTMLElement | null = null;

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
    this.container = container;
  }

  unmount(): void {
    this.container = null;
  }

  resize(_size: RendererSize): void {
    // Stub — wired in Phase 8H
  }

  render(): void {
    // Stub — delegates to existing Konva canvas in Phase 8H
    void this.container;
  }
}
