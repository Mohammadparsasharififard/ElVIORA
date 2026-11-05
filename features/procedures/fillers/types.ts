export type FillerRegionId =
  | "lip"
  | "jaw"
  | "chin"
  | "temple"
  | "cheek"
  | "malar"
  | "nasolabial"
  | "marionette"
  | "pre-jowl"
  | "nose"
  | "tear-trough";

export type FillerDisplacementMode =
  | "radial"
  | "vertical"
  | "horizontal"
  | "lip-volume";

export interface FillerRegionConfig {
  id: FillerRegionId;
  label: string;
  landmarkIndices: number[];
  radius: number;
  maxDisplacement: number;
  mode: FillerDisplacementMode;
}

export interface FillerMeshParams {
  projection: number;
  width: number;
  softness: number;
  naturalness: number;
  blendRadius: number;
  symmetry: number;
  intensity: number;
}

export interface FillerRecommendationMeta {
  needed: boolean;
  volumeMl: number;
  minMl: number;
  maxMl: number;
  rationale: string[];
}

export interface FillerProcedure {
  id: string;
  regionId: FillerRegionId;
  label: string;
  amount: number;
  visible: boolean;
  params: FillerMeshParams;
  recommendation?: FillerRecommendationMeta;
}

export interface FillerWarpPoint {
  x: number;
  y: number;
  radius: number;
  amount: number;
  mode: FillerDisplacementMode;
  side?: "left" | "right" | "center";
}
