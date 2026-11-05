import type { IEngine } from "../core/IEngine";
import type { CameraProjection } from "../core/types";

export interface ICameraController extends IEngine {
  setProjection(projection: CameraProjection): void;
  getProjection(): CameraProjection;
  orbit(deltaX: number, deltaY: number): void;
  pan(deltaX: number, deltaY: number): void;
  zoom(delta: number): void;
  reset(): void;
}
