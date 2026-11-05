import type { ReconstructionInput, ReconstructionResult } from "../core/types";

export interface IReconstructionAdapter {
  readonly name: string;
  reconstruct(input: ReconstructionInput): Promise<ReconstructionResult | null>;
}
