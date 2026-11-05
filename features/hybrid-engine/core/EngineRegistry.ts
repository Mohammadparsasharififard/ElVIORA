import type { CameraController } from "../CameraController/CameraController";
import type { FaceReconstructionEngine } from "../FaceReconstructionEngine/FaceReconstructionEngine";
import type { LightingEngine } from "../LightingEngine/LightingEngine";
import type { MeshEngine } from "../MeshEngine/MeshEngine";
import type { ProcedureEngine } from "../ProcedureEngine/ProcedureEngine";
import type { Renderer2D } from "../Renderer2D/Renderer2D";
import type { Renderer3D } from "../Renderer3D/Renderer3D";
import type { SceneManager } from "../SceneManager/SceneManager";

export interface HybridEngines {
  sceneManager: SceneManager;
  faceReconstruction: FaceReconstructionEngine;
  mesh: MeshEngine;
  procedure: ProcedureEngine;
  renderer2d: Renderer2D;
  renderer3d: Renderer3D;
  lighting: LightingEngine;
  camera: CameraController;
}

export type EngineFactory = () => HybridEngines;
