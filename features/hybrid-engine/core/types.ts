/** "photo" presents the patient's own photograph warped by the 3D edit. */
export type WorkspaceMode = "2d" | "3d" | "photo";

export type CameraProjection = "perspective" | "orthographic";

export interface EngineContext {
  mode: WorkspaceMode;
  containerId?: string;
}

export interface Vector2 {
  x: number;
  y: number;
}

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

export type TextureSource = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

/**
 * Projection from the fitted mesh back into the hero photograph.
 *
 * A vertex goes canonical -> hero pose (scale/rotation/translation), then
 * through the weak-perspective camera into the crop, then out to photo pixels.
 * This is what lets a 3D edit drive a warp of the patient's real photo.
 */
export interface HeroCamera {
  scale: number;
  rotation: number[]; // 3x3 row-major
  translation: number[];
  cam: number[]; // [scale, translateX, translateY]
  crop: { left: number; top: number; size: number };
  imageWidth: number;
  imageHeight: number;
}

export interface FaceMeshData {
  vertices: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  normals?: Float32Array;
  texture?: TextureSource;
  normalMap?: TextureSource;
  roughnessMap?: TextureSource;
  /** Cavity / soft AO; drives MeshPhysicalMaterial.aoMap (R channel). */
  aoMap?: TextureSource;
  wrinkleMap?: TextureSource;
  /** FLAME vertex index per mesh vertex. UV seams duplicate vertices, so
   * anatomical region masks are authored against these indices. */
  sourceIndex?: Uint32Array;
  /** Per-vertex 0..1 multiplier on detail-normal strength, driven by botox. */
  wrinkleDamp?: Float32Array;
  /** Millimetres per mesh unit, from the fitted interpupillary distance. */
  mmPerUnit?: number;
  heroCamera?: HeroCamera;
  heroPhoto?: TextureSource;
}

export type PortraitView =
  | "front"
  | "left_oblique"
  | "right_oblique"
  | "left_profile"
  | "right_profile";

export interface ReconstructionViewInput {
  image: HTMLImageElement | HTMLCanvasElement;
  width: number;
  height: number;
  landmarks?: Array<{ x: number; y: number; z?: number }>;
}

export interface ReconstructionInput {
  image: HTMLImageElement | HTMLCanvasElement;
  width: number;
  height: number;
  landmarks?: Array<{ x: number; y: number; z?: number }>;
  views?: Partial<Record<PortraitView, ReconstructionViewInput>>;
}

export interface ReconstructionResult {
  mesh: FaceMeshData;
  sourceImageUrl: string;
  reconstructedAt: number;
  source?:
    | "flame_multiview"
    | "flame_preview"
    | "photogrammetry"
    | "procedural";
  vertexCount?: number;
}

export interface ProcedureParams {
  volume?: number;
  projection?: number;
  width?: number;
  softness?: number;
  naturalness?: number;
  blendRadius?: number;
  symmetry?: number;
  intensity?: number;
}

export type ProcedureType = "filler" | "botox" | "thread-lift" | "skin";

export interface ProcedureDefinition {
  id: string;
  type: ProcedureType;
  regionId: string;
  params: ProcedureParams;
  visible: boolean;
}

export interface ThreadLiftVector {
  id: string;
  entry: Vector3;
  exit: Vector3;
  direction: Vector3;
  strength: number;
  elasticity: number;
  naturalness: number;
}

export interface LandmarkSyncData {
  landmarks2d: Vector2[];
  landmarks3d: Vector3[];
  aligned: boolean;
}

export interface RendererSize {
  width: number;
  height: number;
}
