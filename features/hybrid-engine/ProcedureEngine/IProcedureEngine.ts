import type { IEngine } from "../core/IEngine";
import type { FaceMeshData, ProcedureDefinition } from "../core/types";

export interface IProcedureEngine extends IEngine {
  applyProcedure(mesh: FaceMeshData, procedure: ProcedureDefinition): FaceMeshData;
  applyAll(mesh: FaceMeshData, procedures: ProcedureDefinition[]): FaceMeshData;
}
