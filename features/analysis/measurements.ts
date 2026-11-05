import {
  FACE_LANDMARKS,
  SYMMETRY_PAIRS
} from "./landmark-indices";
import type {
  FacialFifths,
  FacialMeasurements,
  FacialThirds,
  FaceLandmark,
  GoldenRatioMetrics,
  SymmetryMetrics
} from "./types";
import { computeClinicalHarmonyAnalysis } from "./harmony/clinical-exam";

const PHI = 1.6180339887;
const IDEAL_THIRD = 1 / 3;
const IDEAL_FIFTH = 1 / 5;

function distance(a: FaceLandmark, b: FaceLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function getLandmark(landmarks: FaceLandmark[], index: number): FaceLandmark {
  const landmark = landmarks[index];
  if (!landmark) {
    throw new Error(`Missing landmark at index ${index}.`);
  }

  return landmark;
}

function clampScore(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function balanceScore(ratios: number[], ideal: number): number {
  const deviation =
    ratios.reduce((total, ratio) => total + Math.abs(ratio - ideal), 0) /
    ratios.length;

  return clampScore(100 - (deviation / ideal) * 100);
}

function getMidlineX(landmarks: FaceLandmark[]): number {
  const anchors = [
    FACE_LANDMARKS.NOSE_TIP,
    FACE_LANDMARKS.GLABELLA,
    FACE_LANDMARKS.NOSE_BRIDGE,
    FACE_LANDMARKS.CHIN
  ];

  const sum = anchors.reduce(
    (total, index) => total + getLandmark(landmarks, index).x,
    0
  );

  return sum / anchors.length;
}

function computeThirds(landmarks: FaceLandmark[]): FacialThirds {
  const forehead = getLandmark(landmarks, FACE_LANDMARKS.FOREHEAD_TOP);
  const glabella = getLandmark(landmarks, FACE_LANDMARKS.GLABELLA);
  const subnasale = getLandmark(landmarks, FACE_LANDMARKS.NOSE_BOTTOM);
  const chin = getLandmark(landmarks, FACE_LANDMARKS.CHIN);

  const upper = Math.abs(glabella.y - forehead.y);
  const middle = Math.abs(subnasale.y - glabella.y);
  const lower = Math.abs(chin.y - subnasale.y);
  const total = upper + middle + lower;

  const upperRatio = upper / total;
  const middleRatio = middle / total;
  const lowerRatio = lower / total;

  return {
    upper: upperRatio,
    middle: middleRatio,
    lower: lowerRatio,
    balance: balanceScore([upperRatio, middleRatio, lowerRatio], IDEAL_THIRD)
  };
}

function computeFifths(landmarks: FaceLandmark[]): FacialFifths {
  const leftFace = getLandmark(landmarks, FACE_LANDMARKS.LEFT_FACE);
  const leftEyeOuter = getLandmark(landmarks, FACE_LANDMARKS.LEFT_EYE_OUTER);
  const leftEyeInner = getLandmark(landmarks, FACE_LANDMARKS.LEFT_EYE_INNER);
  const rightEyeInner = getLandmark(landmarks, FACE_LANDMARKS.RIGHT_EYE_INNER);
  const rightEyeOuter = getLandmark(landmarks, FACE_LANDMARKS.RIGHT_EYE_OUTER);
  const rightFace = getLandmark(landmarks, FACE_LANDMARKS.RIGHT_FACE);

  const segments: [number, number, number, number, number] = [
    distance(leftFace, leftEyeOuter),
    distance(leftEyeOuter, leftEyeInner),
    distance(leftEyeInner, rightEyeInner),
    distance(rightEyeInner, rightEyeOuter),
    distance(rightEyeOuter, rightFace)
  ];

  const total = segments.reduce((sum, value) => sum + value, 0);
  const ratios = segments.map((value) => value / total) as [
    number,
    number,
    number,
    number,
    number
  ];

  return {
    segments: ratios,
    balance: balanceScore(ratios, IDEAL_FIFTH)
  };
}

function computeGoldenRatio(landmarks: FaceLandmark[]): GoldenRatioMetrics {
  const forehead = getLandmark(landmarks, FACE_LANDMARKS.FOREHEAD_TOP);
  const chin = getLandmark(landmarks, FACE_LANDMARKS.CHIN);
  const leftFace = getLandmark(landmarks, FACE_LANDMARKS.LEFT_FACE);
  const rightFace = getLandmark(landmarks, FACE_LANDMARKS.RIGHT_FACE);
  const leftMouth = getLandmark(landmarks, FACE_LANDMARKS.LEFT_MOUTH);
  const rightMouth = getLandmark(landmarks, FACE_LANDMARKS.RIGHT_MOUTH);
  const leftNostril = getLandmark(landmarks, 129);
  const rightNostril = getLandmark(landmarks, 358);

  const faceHeight = distance(forehead, chin);
  const faceWidth = distance(leftFace, rightFace);
  const faceHeightToWidth = faceHeight / faceWidth;

  const lipWidth = distance(leftMouth, rightMouth);
  const noseWidth = distance(leftNostril, rightNostril);
  const lipToNoseWidth = lipWidth / noseWidth;

  const heightDeviation = Math.abs(faceHeightToWidth - PHI) / PHI;
  const lipDeviation = Math.abs(lipToNoseWidth - PHI) / PHI;
  const phiDeviation = (heightDeviation + lipDeviation) / 2;

  const heightScore = clampScore(100 - heightDeviation * 100);
  const lipScore = clampScore(100 - lipDeviation * 100);

  return {
    faceHeightToWidth,
    lipToNoseWidth,
    phiDeviation,
    score: clampScore((heightScore + lipScore) / 2)
  };
}

function computeSymmetry(landmarks: FaceLandmark[]): SymmetryMetrics {
  const midlineX = getMidlineX(landmarks);
  let totalDeviation = 0;
  let count = 0;

  for (const [leftIndex, rightIndex] of SYMMETRY_PAIRS) {
    const left = getLandmark(landmarks, leftIndex);
    const right = getLandmark(landmarks, rightIndex);
    const leftDistance = Math.abs(midlineX - left.x);
    const rightDistance = Math.abs(right.x - midlineX);
    const average = (leftDistance + rightDistance) / 2;

    if (average < 0.0001) {
      continue;
    }

    totalDeviation += Math.abs(leftDistance - rightDistance) / average;
    count += 1;
  }

  const averageDeviation = count === 0 ? 1 : totalDeviation / count;

  return {
    averageDeviation,
    score: clampScore(100 - averageDeviation * 100)
  };
}

function computeBeautyScore(
  thirds: FacialThirds,
  fifths: FacialFifths,
  goldenRatio: GoldenRatioMetrics,
  symmetry: SymmetryMetrics
): number {
  return clampScore(
    thirds.balance * 0.25 +
      fifths.balance * 0.25 +
      symmetry.score * 0.3 +
      goldenRatio.score * 0.2
  );
}

export function computeFacialMeasurements(
  landmarks: FaceLandmark[]
): FacialMeasurements {
  const thirds = computeThirds(landmarks);
  const fifths = computeFifths(landmarks);
  const goldenRatio = computeGoldenRatio(landmarks);
  const symmetry = computeSymmetry(landmarks);
  const clinicalRaw = computeClinicalHarmonyAnalysis(landmarks);

  return {
    thirds,
    fifths,
    goldenRatio,
    symmetry,
    beautyScore: computeBeautyScore(thirds, fifths, goldenRatio, symmetry),
    clinical: clinicalRaw
      ? {
          facialHeightMm: clinicalRaw.facialHeightMm,
          lowerThirdMm: clinicalRaw.lowerThirdMm,
          upperThirdMm: clinicalRaw.upperThirdMm,
          middleThirdMm: clinicalRaw.middleThirdMm,
          faceShapeHint: clinicalRaw.faceShapeHint,
          facialTypeHint: clinicalRaw.facialTypeHint,
          jawlineDefinition: clinicalRaw.jawlineDefinition,
          midlineHint: clinicalRaw.midlineHint,
          mouthWidthHint: clinicalRaw.mouthWidthHint,
          nasalWidthHint: clinicalRaw.nasalWidthHint,
          masseterHypertrophyFlag: clinicalRaw.masseterHypertrophyFlag,
          widths: {
            faceWidthMm: clinicalRaw.widths.faceWidthMm,
            frontotemporalMm: clinicalRaw.widths.frontotemporalMm,
            interpupillaryMm: clinicalRaw.widths.interpupillaryMm,
            intercanthalMm: clinicalRaw.widths.intercanthalMm,
            interalarMm: clinicalRaw.widths.interalarMm,
            bizygomaticMm: clinicalRaw.widths.bizygomaticMm,
            bigonialMm: clinicalRaw.widths.bigonialMm,
            commissureMm: clinicalRaw.widths.commissureMm,
            noseLengthMm: clinicalRaw.widths.noseLengthMm
          },
          lips: {
            upperLipLengthMm: clinicalRaw.lips.upperLipLengthMm,
            lowerLipLengthMm: clinicalRaw.lips.lowerLipLengthMm,
            interlabialGapMm: clinicalRaw.lips.interlabialGapMm,
            upperShareOfLowerThird: clinicalRaw.lips.upperShareOfLowerThird
          },
          ratios: clinicalRaw.ratios,
          arnett: clinicalRaw.arnett,
          examChecklist: clinicalRaw.examChecklist,
          planningHints: clinicalRaw.planningHints.map((h) => ({
            id: h.id,
            title: h.title,
            detail: h.detail,
            level: h.level
          }))
        }
      : undefined,
    computedAt: Date.now()
  };
}

export function formatPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatRatio(value: number, digits = 2): string {
  return value.toFixed(digits);
}
