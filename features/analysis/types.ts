export interface FaceLandmark {
  x: number;
  y: number;
  z: number;
}

export interface FaceBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FaceDetectionResult {
  landmarks: FaceLandmark[];
  boundingBox: FaceBoundingBox;
  confidence: number;
  detectedAt: number;
  transformationMatrix?: Float32Array | number[];
}

export type AnalysisStatus = "idle" | "loading" | "detecting" | "ready" | "error";

export interface DocumentPoint {
  x: number;
  y: number;
}

export interface FacialThirds {
  upper: number;
  middle: number;
  lower: number;
  balance: number;
}

export interface FacialFifths {
  segments: [number, number, number, number, number];
  balance: number;
}

export interface GoldenRatioMetrics {
  faceHeightToWidth: number;
  lipToNoseWidth: number;
  phiDeviation: number;
  score: number;
}

export interface SymmetryMetrics {
  score: number;
  averageDeviation: number;
}

export interface ArnettMetricSummary {
  id: string;
  label: string;
  measuredMm: number | null;
  meanMm: number;
  sdMm: number;
  zScore: number | null;
  status: "within" | "short" | "long" | "unknown";
  note: string;
}

export interface ClinicalExamSummary {
  id: string;
  section: string;
  label: string;
  detail: string;
  level: "ok" | "review" | "info";
}

export interface ClinicalHarmonyMetrics {
  facialHeightMm: number;
  lowerThirdMm: number;
  upperThirdMm?: number;
  middleThirdMm?: number;
  faceShapeHint: "oval" | "square" | "triangular" | "undetermined";
  facialTypeHint?:
    | "mesocephalic"
    | "dolichocephalic"
    | "brachycephalic"
    | "undetermined";
  jawlineDefinition: "soft" | "moderate" | "defined";
  midlineHint: "coincident" | "deviated";
  mouthWidthHint?: "narrow" | "proportional" | "wide";
  nasalWidthHint?: "narrow" | "average" | "wide";
  masseterHypertrophyFlag?: boolean;
  widths: {
    faceWidthMm: number;
    frontotemporalMm?: number;
    interpupillaryMm: number;
    intercanthalMm: number;
    interalarMm: number;
    bizygomaticMm: number;
    bigonialMm: number;
    commissureMm: number;
    noseLengthMm: number;
  };
  lips: {
    upperLipLengthMm: number;
    lowerLipLengthMm: number;
    interlabialGapMm: number;
    upperShareOfLowerThird?: number;
  };
  ratios?: {
    goOverZy: number;
    zyMinusGoPct: number;
    ftOverZy: number;
    heightOverZy: number;
    zyOverHeight: number;
    nasalIndex: number;
    willisCanthusToCommissureMm: number;
    willisSnToChinMm: number;
    willisDeltaMm: number;
  };
  arnett: ArnettMetricSummary[];
  examChecklist: ClinicalExamSummary[];
  planningHints?: Array<{
    id: string;
    title: string;
    detail: string;
    level: "ok" | "review" | "info" | "caution";
  }>;
}

export interface FacialMeasurements {
  thirds: FacialThirds;
  fifths: FacialFifths;
  goldenRatio: GoldenRatioMetrics;
  symmetry: SymmetryMetrics;
  beautyScore: number;
  /** Course-based Arnett + clinical exam estimates (frontal planning). */
  clinical?: ClinicalHarmonyMetrics;
  computedAt: number;
}
