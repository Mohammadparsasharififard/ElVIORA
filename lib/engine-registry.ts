import { CameraController } from "@/features/hybrid-engine/CameraController/CameraController";
import type { HybridEngines } from "@/features/hybrid-engine/core/EngineRegistry";
import { FaceReconstructionEngine } from "@/features/hybrid-engine/FaceReconstructionEngine/FaceReconstructionEngine";
import { LightingEngine } from "@/features/hybrid-engine/LightingEngine/LightingEngine";
import { MeshEngine } from "@/features/hybrid-engine/MeshEngine/MeshEngine";
import { ProcedureEngine } from "@/features/hybrid-engine/ProcedureEngine/ProcedureEngine";
import { Renderer2D } from "@/features/hybrid-engine/Renderer2D/Renderer2D";
import { Renderer3D } from "@/features/hybrid-engine/Renderer3D/Renderer3D";
import { SceneManager } from "@/features/hybrid-engine/SceneManager/SceneManager";

export function createEngineRegistry(): HybridEngines {
  const renderer2d = new Renderer2D();
  const renderer3d = new Renderer3D();
  const lighting = new LightingEngine();
  const camera = new CameraController();
  const mesh = new MeshEngine();
  const procedure = new ProcedureEngine();
  const faceReconstruction = new FaceReconstructionEngine();
  const sceneManager = new SceneManager(renderer2d, renderer3d);

  return {
    sceneManager,
    faceReconstruction,
    mesh,
    procedure,
    renderer2d,
    renderer3d,
    lighting,
    camera
  };
}

let registrySingleton: HybridEngines | null = null;

export function getEngineRegistry(): HybridEngines {
  if (!registrySingleton) {
    registrySingleton = createEngineRegistry();
  }

  return registrySingleton;
}

export function resetEngineRegistry(): void {
  if (registrySingleton) {
    registrySingleton.sceneManager.dispose();
    registrySingleton.faceReconstruction.dispose();
    registrySingleton.mesh.dispose();
    registrySingleton.procedure.dispose();
    registrySingleton.renderer2d.dispose();
    registrySingleton.renderer3d.dispose();
    registrySingleton.lighting.dispose();
    registrySingleton.camera.dispose();
    registrySingleton = null;
  }
}
