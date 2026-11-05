import type { EngineContext, ReconstructionInput, ReconstructionResult } from "../core/types";
import { ProceduralFaceWrapper } from "../adapters/ProceduralFaceWrapper";
import type { IReconstructionAdapter } from "../adapters/IReconstructionAdapter";
import type { IFaceReconstructionEngine } from "./IFaceReconstructionEngine";

export class FaceReconstructionEngine implements IFaceReconstructionEngine {
  readonly name = "FaceReconstructionEngine";

  private initialized = false;
  private lastResult: ReconstructionResult | null = null;
  private adapter: IReconstructionAdapter = new ProceduralFaceWrapper();

  async init(_context: EngineContext): Promise<void> {
    this.initialized = true;
  }

  dispose(): void {
    this.lastResult = null;
    this.initialized = false;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  setAdapter(adapter: IReconstructionAdapter): void {
    this.adapter = adapter;
  }

  async reconstruct(input: ReconstructionInput): Promise<ReconstructionResult | null> {
    const result = await this.adapter.reconstruct(input);
    this.lastResult = result;
    return result;
  }

  getLastResult(): ReconstructionResult | null {
    return this.lastResult;
  }

  setLastResult(result: ReconstructionResult | null): void {
    this.lastResult = result;
  }
}
