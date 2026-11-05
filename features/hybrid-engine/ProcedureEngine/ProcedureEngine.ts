import type {
  EngineContext,
  FaceMeshData,
  ProcedureDefinition
} from "../core/types";
import { botoxEngine } from "../procedures/BotoxEngine";
import { fillerEngine } from "../procedures/FillerEngine";
import { threadLiftEngine } from "../procedures/ThreadLiftEngine";
import type { IProcedureEngine } from "./IProcedureEngine";

export interface ProcedureContext {
  landmarks?: Array<{ x: number; y: number; z?: number }>;
  imageWidth?: number;
  imageHeight?: number;
  threadLiftVectors?: import("../core/types").ThreadLiftVector[];
}

export class ProcedureEngine implements IProcedureEngine {
  readonly name = "ProcedureEngine";

  private initialized = false;
  private context: ProcedureContext = {};

  async init(_context: EngineContext): Promise<void> {
    this.initialized = true;
  }

  dispose(): void {
    this.initialized = false;
    this.context = {};
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  setContext(context: ProcedureContext): void {
    this.context = context;
  }

  applyProcedure(mesh: FaceMeshData, procedure: ProcedureDefinition): FaceMeshData {
    const { landmarks = [], imageWidth = 1, imageHeight = 1 } = this.context;

    if (procedure.type === "filler" && landmarks.length > 0) {
      return fillerEngine.fromProcedureDefinition(
        mesh,
        procedure,
        landmarks as import("@/features/analysis/types").FaceLandmark[],
        imageWidth,
        imageHeight
      );
    }

    if (procedure.type === "botox" && landmarks.length > 0) {
      return botoxEngine.applyProcedure(
        mesh,
        procedure,
        landmarks,
        imageWidth,
        imageHeight
      );
    }

    if (procedure.type === "thread-lift" && this.context.threadLiftVectors) {
      return threadLiftEngine.applyAll(mesh, this.context.threadLiftVectors);
    }

    return mesh;
  }

  applyAll(mesh: FaceMeshData, procedures: ProcedureDefinition[]): FaceMeshData {
    return procedures.reduce(
      (current, procedure) => this.applyProcedure(current, procedure),
      mesh
    );
  }
}
