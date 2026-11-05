import type { IEngine } from "../core/IEngine";
import type { ReconstructionInput, ReconstructionResult } from "../core/types";

export interface IFaceReconstructionEngine extends IEngine {
  reconstruct(input: ReconstructionInput): Promise<ReconstructionResult | null>;
  getLastResult(): ReconstructionResult | null;
}
