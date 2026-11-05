/**
 * Clinical examination metrics for 2D analysis.
 *
 * Sources:
 * - Chapter 5 “Facial Analysis for Dermal Filler Injections” (filler.pdf)
 * - Course clinical exam / Arnett soft-tissue references
 *
 * Millimetres are scaled from MediaPipe landmarks using Arnett mean facial
 * height as the calibration ruler — consultation planning only.
 */

import { FACE_LANDMARKS } from "@/features/analysis/landmark-indices";
import type { FaceLandmark } from "@/features/analysis/types";

import {
  ARNETT_FACIAL_HEIGHT_MEAN_MM,
  compareToArnett,
  type ArnettComparison
} from "./arnett-norms";
import {
  CARDINAL_INJECTION_SITES,
  CHAPTER5_RATIOS,
  CHAPTER5_WIDTH_NORMS,
  type CardinalInjectionSiteId
} from "./chapter5-norms";

function dist(a: FaceLandmark, b: FaceLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function mid(a: FaceLandmark, b: FaceLandmark): FaceLandmark {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: ((a.z ?? 0) + (b.z ?? 0)) / 2
  };
}

function get(landmarks: FaceLandmark[], index: number): FaceLandmark | null {
  return landmarks[index] ?? null;
}

export interface ClinicalWidthMetrics {
  faceWidthMm: number;
  frontotemporalMm: number;
  interpupillaryMm: number;
  intercanthalMm: number;
  interalarMm: number;
  bizygomaticMm: number;
  bigonialMm: number;
  commissureMm: number;
  noseLengthMm: number;
  noseSmileWidthProxyMm: number;
}

export interface ClinicalLipMetrics {
  upperLipLengthMm: number;
  lowerLipLengthMm: number;
  interlabialGapMm: number;
  upperLipThicknessProxyMm: number;
  lowerLipThicknessProxyMm: number;
  centralIncisorDisplayProxyMm: number;
  /** Sn → St share of Sn → Me (ideal ≈ 1/3). */
  upperShareOfLowerThird: number;
}

export interface Chapter5RatioMetrics {
  goOverZy: number;
  zyMinusGoPct: number;
  ftOverZy: number;
  heightOverZy: number;
  zyOverHeight: number;
  nasalIndex: number;
  willisCanthusToCommissureMm: number;
  willisSnToChinMm: number;
  willisDeltaMm: number;
}

export interface Chapter5PlanningHint {
  id: string;
  siteId?: CardinalInjectionSiteId;
  title: string;
  detail: string;
  level: "ok" | "review" | "info" | "caution";
}

export interface ClinicalHarmonyAnalysis {
  mmPerUnit: number;
  facialHeightMm: number;
  lowerThirdMm: number;
  upperThirdMm: number;
  middleThirdMm: number;
  widths: ClinicalWidthMetrics;
  lips: ClinicalLipMetrics;
  ratios: Chapter5RatioMetrics;
  arnett: ArnettComparison[];
  faceShapeHint: "oval" | "square" | "triangular" | "undetermined";
  facialTypeHint: "mesocephalic" | "dolichocephalic" | "brachycephalic" | "undetermined";
  jawlineDefinition: "soft" | "moderate" | "defined";
  midlineHint: "coincident" | "deviated";
  mouthWidthHint: "narrow" | "proportional" | "wide";
  nasalWidthHint: "narrow" | "average" | "wide";
  masseterHypertrophyFlag: boolean;
  planningHints: Chapter5PlanningHint[];
  examChecklist: ClinicalExamItem[];
}

export interface ClinicalExamItem {
  id: string;
  section: string;
  label: string;
  detail: string;
  level: "ok" | "review" | "info";
}

export function computeClinicalHarmonyAnalysis(
  landmarks: FaceLandmark[]
): ClinicalHarmonyAnalysis | null {
  const forehead = get(landmarks, FACE_LANDMARKS.FOREHEAD_TOP);
  const chin = get(landmarks, FACE_LANDMARKS.CHIN);
  const glabella = get(landmarks, FACE_LANDMARKS.GLABELLA);
  const subnasale = get(landmarks, FACE_LANDMARKS.NOSE_BOTTOM);
  const noseTip = get(landmarks, FACE_LANDMARKS.NOSE_TIP);
  const nasion = get(landmarks, FACE_LANDMARKS.NOSE_BRIDGE) ?? glabella;
  const leftFace = get(landmarks, FACE_LANDMARKS.LEFT_FACE);
  const rightFace = get(landmarks, FACE_LANDMARKS.RIGHT_FACE);
  const leftEyeOuter = get(landmarks, FACE_LANDMARKS.LEFT_EYE_OUTER);
  const leftEyeInner = get(landmarks, FACE_LANDMARKS.LEFT_EYE_INNER);
  const rightEyeOuter = get(landmarks, FACE_LANDMARKS.RIGHT_EYE_OUTER);
  const rightEyeInner = get(landmarks, FACE_LANDMARKS.RIGHT_EYE_INNER);
  const leftMouth = get(landmarks, FACE_LANDMARKS.LEFT_MOUTH);
  const rightMouth = get(landmarks, FACE_LANDMARKS.RIGHT_MOUTH);
  const leftBrow = get(landmarks, FACE_LANDMARKS.LEFT_BROW);
  const rightBrow = get(landmarks, FACE_LANDMARKS.RIGHT_BROW);
  const upperLip = get(landmarks, 13);
  const lowerLip = get(landmarks, 14);
  const stomion =
    upperLip && lowerLip ? mid(upperLip, lowerLip) : upperLip ?? lowerLip;
  const leftNostril = get(landmarks, 129);
  const rightNostril = get(landmarks, 358);
  const leftZygoma = get(landmarks, 123) ?? leftFace;
  const rightZygoma = get(landmarks, 352) ?? rightFace;
  // Gonion: prefer jaw-angle verts over cheek contour.
  const leftGonion = get(landmarks, 172) ?? get(landmarks, 58) ?? leftFace;
  const rightGonion = get(landmarks, 397) ?? get(landmarks, 288) ?? rightFace;
  // Frontotemporal ≈ temporal crest / brow-tail region.
  const leftFt = get(landmarks, 54) ?? leftBrow ?? leftFace;
  const rightFt = get(landmarks, 284) ?? rightBrow ?? rightFace;

  if (!forehead || !chin || !subnasale || !leftFace || !rightFace) {
    return null;
  }

  const facialHeight = dist(forehead, chin);
  if (facialHeight < 1e-6) {
    return null;
  }

  const mmPerUnit = ARNETT_FACIAL_HEIGHT_MEAN_MM / facialHeight;
  const toMm = (value: number) => value * mmPerUnit;

  const leftPupil =
    get(landmarks, 468) ??
    (leftEyeOuter && leftEyeInner ? mid(leftEyeOuter, leftEyeInner) : null);
  const rightPupil =
    get(landmarks, 473) ??
    (rightEyeOuter && rightEyeInner ? mid(rightEyeOuter, rightEyeInner) : null);

  // Medial iris ≈ blend of pupil toward inner canthus (Suguino line).
  const leftMedialIris =
    leftPupil && leftEyeInner
      ? {
          x: leftPupil.x * 0.35 + leftEyeInner.x * 0.65,
          y: leftPupil.y * 0.35 + leftEyeInner.y * 0.65,
          z: 0
        }
      : null;
  const rightMedialIris =
    rightPupil && rightEyeInner
      ? {
          x: rightPupil.x * 0.35 + rightEyeInner.x * 0.65,
          y: rightPupil.y * 0.35 + rightEyeInner.y * 0.65,
          z: 0
        }
      : null;

  const browLineY =
    leftBrow && rightBrow ? (leftBrow.y + rightBrow.y) / 2 : glabella?.y ?? forehead.y;

  const widths: ClinicalWidthMetrics = {
    faceWidthMm: toMm(dist(leftFace, rightFace)),
    frontotemporalMm: leftFt && rightFt ? toMm(dist(leftFt, rightFt)) : 0,
    interpupillaryMm:
      leftPupil && rightPupil ? toMm(dist(leftPupil, rightPupil)) : 0,
    intercanthalMm:
      leftEyeInner && rightEyeInner
        ? toMm(dist(leftEyeInner, rightEyeInner))
        : 0,
    interalarMm:
      leftNostril && rightNostril ? toMm(dist(leftNostril, rightNostril)) : 0,
    bizygomaticMm:
      leftZygoma && rightZygoma ? toMm(dist(leftZygoma, rightZygoma)) : 0,
    bigonialMm:
      leftGonion && rightGonion ? toMm(dist(leftGonion, rightGonion)) : 0,
    commissureMm:
      leftMouth && rightMouth ? toMm(dist(leftMouth, rightMouth)) : 0,
    noseLengthMm:
      nasion && noseTip
        ? toMm(dist(nasion, noseTip))
        : glabella && noseTip
          ? toMm(dist(glabella, noseTip))
          : 0,
    noseSmileWidthProxyMm:
      leftNostril && rightNostril
        ? toMm(dist(leftNostril, rightNostril) * 1.15)
        : 0
  };

  const upperLipLengthMm =
    stomion && subnasale ? toMm(dist(subnasale, stomion)) : 0;
  const lowerLipLengthMm =
    stomion && chin ? toMm(dist(stomion, chin)) : 0;
  const interlabialGapMm =
    upperLip && lowerLip ? toMm(Math.max(0, dist(upperLip, lowerLip))) : 0;
  const lowerThirdMm = toMm(dist(subnasale, chin));
  const facialHeightMm = toMm(facialHeight);
  const upperThirdMm = toMm(Math.abs(browLineY - forehead.y));
  const middleThirdMm = toMm(Math.abs(subnasale.y - browLineY));

  const lips: ClinicalLipMetrics = {
    upperLipLengthMm,
    lowerLipLengthMm,
    interlabialGapMm,
    upperLipThicknessProxyMm: upperLipLengthMm * 0.55,
    lowerLipThicknessProxyMm:
      upperLip && lowerLip ? toMm(dist(upperLip, lowerLip) * 0.85) : 0,
    centralIncisorDisplayProxyMm: interlabialGapMm * 0.45,
    upperShareOfLowerThird:
      lowerThirdMm > 1e-3 ? upperLipLengthMm / lowerThirdMm : 0
  };

  const willisA =
    leftEyeOuter && leftMouth && rightEyeOuter && rightMouth
      ? toMm(
          (dist(leftEyeOuter, leftMouth) + dist(rightEyeOuter, rightMouth)) / 2
        )
      : 0;
  const willisB = lowerThirdMm;
  const goOverZy =
    widths.bizygomaticMm > 1e-3
      ? widths.bigonialMm / widths.bizygomaticMm
      : 0;
  const zyMinusGoPct =
    widths.bizygomaticMm > 1e-3
      ? (widths.bizygomaticMm - widths.bigonialMm) / widths.bizygomaticMm
      : 0;
  const ftOverZy =
    widths.bizygomaticMm > 1e-3
      ? widths.frontotemporalMm / widths.bizygomaticMm
      : 0;
  const heightOverZy =
    widths.bizygomaticMm > 1e-3
      ? facialHeightMm / widths.bizygomaticMm
      : 0;
  const zyOverHeight =
    facialHeightMm > 1e-3 ? widths.bizygomaticMm / facialHeightMm : 0;
  const nasalIndex =
    widths.noseLengthMm > 1e-3
      ? (widths.interalarMm / widths.noseLengthMm) * 100
      : 0;

  const ratios: Chapter5RatioMetrics = {
    goOverZy,
    zyMinusGoPct,
    ftOverZy,
    heightOverZy,
    zyOverHeight,
    nasalIndex,
    willisCanthusToCommissureMm: willisA,
    willisSnToChinMm: willisB,
    willisDeltaMm: willisA - willisB
  };

  const arnett = [
    compareToArnett("facial_height", facialHeightMm),
    compareToArnett("lower_third", lowerThirdMm),
    compareToArnett("upper_lip_length", upperLipLengthMm || null),
    compareToArnett("lower_lip_length", lowerLipLengthMm || null),
    compareToArnett("interlabial_gap", interlabialGapMm || null),
    compareToArnett("upper_lip_thickness", lips.upperLipThicknessProxyMm || null),
    compareToArnett("lower_lip_thickness", lips.lowerLipThicknessProxyMm || null)
  ];

  const faceShapeHint: ClinicalHarmonyAnalysis["faceShapeHint"] =
    goOverZy > 0 && goOverZy < 0.78
      ? "triangular"
      : goOverZy > 0.92
        ? "square"
        : widths.faceWidthMm / facialHeightMm < 0.72
          ? "oval"
          : "undetermined";

  const facialTypeHint: ClinicalHarmonyAnalysis["facialTypeHint"] =
    heightOverZy >= 1.38
      ? "dolichocephalic"
      : heightOverZy > 0 && heightOverZy <= 1.22
        ? "brachycephalic"
        : heightOverZy > 0
          ? "mesocephalic"
          : "undetermined";

  const jawSpread = Math.abs(widths.bizygomaticMm - widths.bigonialMm);
  const jawlineDefinition: ClinicalHarmonyAnalysis["jawlineDefinition"] =
    jawSpread < 8 ? "soft" : jawSpread < 16 ? "moderate" : "defined";

  // Ch.5 midline = midpoint between medial canthi only.
  const midX =
    leftEyeInner && rightEyeInner
      ? (leftEyeInner.x + rightEyeInner.x) / 2
      : ([FACE_LANDMARKS.GLABELLA, FACE_LANDMARKS.NOSE_TIP, FACE_LANDMARKS.CHIN]
          .map((index) => get(landmarks, index))
          .filter(Boolean) as FaceLandmark[]
        ).reduce((sum, point) => sum + point.x, 0) / 3;
  const mouthMid =
    leftMouth && rightMouth ? (leftMouth.x + rightMouth.x) / 2 : midX;
  const midlineHint: ClinicalHarmonyAnalysis["midlineHint"] =
    Math.abs(mouthMid - midX) > 0.012 ? "deviated" : "coincident";

  // Medial iris line vs commissure (Suguino).
  let mouthWidthHint: ClinicalHarmonyAnalysis["mouthWidthHint"] = "proportional";
  if (leftMedialIris && rightMedialIris && leftMouth && rightMouth) {
    const leftNarrow = leftMouth.x > leftMedialIris.x + 0.004;
    const rightNarrow = rightMouth.x < rightMedialIris.x - 0.004;
    const leftWide = leftMouth.x < leftMedialIris.x - 0.008;
    const rightWide = rightMouth.x > rightMedialIris.x + 0.008;
    if (leftNarrow || rightNarrow) mouthWidthHint = "narrow";
    else if (leftWide || rightWide || widths.commissureMm > 50) {
      mouthWidthHint = "wide";
    }
  } else if (widths.commissureMm > 50) {
    mouthWidthHint = "wide";
  } else if (
    widths.commissureMm > 0 &&
    widths.commissureMm < CHAPTER5_WIDTH_NORMS.commissureWomenMm.mean - 4
  ) {
    mouthWidthHint = "narrow";
  }

  // Alar line vs intercanthal: wide if alar ≫ ICD.
  let nasalWidthHint: ClinicalHarmonyAnalysis["nasalWidthHint"] = "average";
  if (widths.interalarMm > 0 && widths.intercanthalMm > 0) {
    const ratio = widths.interalarMm / widths.intercanthalMm;
    if (ratio > 1.12) nasalWidthHint = "wide";
    else if (ratio < 0.88) nasalWidthHint = "narrow";
  }

  const masseterHypertrophyFlag =
    zyMinusGoPct > 0 && zyMinusGoPct < CHAPTER5_RATIOS.masseterGapMax;

  const planningHints: Chapter5PlanningHint[] = [];

  planningHints.push({
    id: "philosophy",
    title: "Proportion over absolute numbers",
    detail:
      "Ch.5: a harmonious face is proportional (vertical & horizontal, frontal & profile) — classify features dominant / median / slightly dominant.",
    level: "info"
  });

  if (masseterHypertrophyFlag) {
    planningHints.push({
      id: "masseter",
      siteId: "gonion",
      title: "Possible masseter hypertrophy",
      detail: `Zy−Go gap ${(zyMinusGoPct * 100).toFixed(1)}% (<4%). Ch.5 prefers BoNTA for masseter width before / with Go filler.`,
      level: "review"
    });
  }

  if (goOverZy > 0 && Math.abs(goOverZy - CHAPTER5_RATIOS.goOverZyIdeal) > 0.06) {
    planningHints.push({
      id: "go-zy",
      siteId: goOverZy > CHAPTER5_RATIOS.goOverZyIdeal ? "zygion" : "gonion",
      title: "Zy–Go taper off ideal",
      detail: `Go/Zy ${(goOverZy * 100).toFixed(0)}% (cohort ideal ~89%, Zy−11%). Consider Zy and/or Go contouring per facial goal.`,
      level: "review"
    });
  }

  if (ftOverZy > 0 && (ftOverZy < 0.78 || ftOverZy > 0.9)) {
    planningHints.push({
      id: "ft-zy",
      siteId: "brow-arch",
      title: "Frontotemporal vs bizygomatic",
      detail: `Ft/Zy ${(ftOverZy * 100).toFixed(0)}% (ideal 80–85%). Brow-arch / Ft volume can reduce ocular dominance.`,
      level: "review"
    });
  }

  if (Math.abs(ratios.willisDeltaMm) > 4) {
    planningHints.push({
      id: "willis",
      siteId: "menton",
      title: "Willis gauge imbalance",
      detail: `Canthus→commissure ${willisA.toFixed(1)} mm vs Sn→chin ${willisB.toFixed(1)} mm. Short lower third → consider chin base and/or nasolabial-angle lengthening.`,
      level: "review"
    });
  }

  if (
    lips.upperShareOfLowerThird > 0 &&
    Math.abs(lips.upperShareOfLowerThird - CHAPTER5_RATIOS.upperShareOfLowerThird) >
      0.08
  ) {
    planningHints.push({
      id: "lower-third-split",
      siteId: "menton",
      title: "Lower-third lip/chin share",
      detail: `Sn–St is ${(lips.upperShareOfLowerThird * 100).toFixed(0)}% of Sn–Me (ideal ~33% / 67%). Plan vermilion, philtrum, mentolabial, or chin-base lengthening as needed.`,
      level: "review"
    });
  }

  if (mouthWidthHint === "narrow") {
    planningHints.push({
      id: "mouth-width",
      title: "Mouth width (medial iris line)",
      detail:
        "Commissure reads medial to the medial-iris line. Ch.5: lip filler can widen ~2 mm/side; leave 3 mm vermilion free at corners if volume without width is desired.",
      level: "review"
    });
  }

  if (nasalWidthHint === "wide") {
    planningHints.push({
      id: "nasal-width",
      title: "Wide nose (alar vs intercanthal)",
      detail:
        "Alar width exceeds intercanthal reference. Options include increasing labial dominance; tip/supratip lengthening is flagged very dangerous (Ch. 7).",
      level: "caution"
    });
  }

  if (nasalIndex > 0) {
    const band =
      nasalIndex < CHAPTER5_RATIOS.nasalIndexLeptoMax
        ? "leptorrhine"
        : nasalIndex <= CHAPTER5_RATIOS.nasalIndexMesoMax
          ? "mesorrhine"
          : "platyrrhine";
    planningHints.push({
      id: "nasal-index",
      title: `Nasal index · ${band}`,
      detail: `Index ${nasalIndex.toFixed(0)} ((breadth/length)×100). Nasal root / tip / supratip fillers are high-risk — defer to Ch. 7 anatomy.`,
      level: nasalIndex > CHAPTER5_RATIOS.nasalIndexMesoMax ? "caution" : "info"
    });
  }

  if (midlineHint === "deviated") {
    planningHints.push({
      id: "midline",
      title: "Midline offset",
      detail:
        "Mouth/chin may deviate from the intercanthal midline. Prefer unilateral commissure / Go / Mel′ / malar correction after clinical confirmation.",
      level: "review"
    });
  }

  if (facialTypeHint === "brachycephalic" || facialTypeHint === "dolichocephalic") {
    const brow = CARDINAL_INJECTION_SITES.find((s) => s.id === "brow-arch");
    planningHints.push({
      id: "facial-type",
      siteId: facialTypeHint === "dolichocephalic" ? undefined : "brow-arch",
      title: `Facial type · ${facialTypeHint}`,
      detail:
        facialTypeHint === "brachycephalic"
          ? `Short face pattern (H/Zy ${heightOverZy.toFixed(2)}). Ch.5 lengthening: brow arch, nasolabial angle, vermilion, philtrum, mentolabial sulcus, chin base. ${brow?.objectives.join("; ")}.`
          : `Long face pattern (H/Zy ${heightOverZy.toFixed(2)}). Emphasize horizontal definition (Zy / Go / Mel′) over further vertical lengthening.`,
      level: "info"
    });
  }

  // Always surface the five cardinal sites as planning reference.
  for (const site of CARDINAL_INJECTION_SITES) {
    planningHints.push({
      id: `cardinal-${site.id}`,
      siteId: site.id,
      title: `Cardinal site · ${site.label}`,
      detail: `${site.location}. Goals: ${site.objectives.join("; ")}.${
        site.techniqueNote ? ` ${site.techniqueNote}` : ""
      }`,
      level: "info"
    });
  }

  const examChecklist: ClinicalExamItem[] = [
    {
      id: "workflow",
      section: "Workflow",
      label: "Ch.5 consultation path",
      detail:
        "Visual → oral report → calipers → 7-view photos → digital rulers/angles → large-screen presentation (~30 min) with signed plan.",
      level: "info"
    },
    {
      id: "face-shape",
      section: "Face",
      label: "Face shape / type",
      detail: `Shape hint ${faceShapeHint}; type ${facialTypeHint} (H/Zy ${heightOverZy.toFixed(2)}, ideal ♀~1.3).`,
      level: "info"
    },
    {
      id: "six-widths",
      section: "Widths",
      label: "Six frontal widths (Fig 5-16)",
      detail: `Ft ${widths.frontotemporalMm.toFixed(1)} · IPD ${widths.interpupillaryMm.toFixed(1)} · Zy ${widths.bizygomaticMm.toFixed(1)} · Interalar ${widths.interalarMm.toFixed(1)} · Go ${widths.bigonialMm.toFixed(1)} · Commissure ${widths.commissureMm.toFixed(1)} mm`,
      level: "info"
    },
    {
      id: "width-norms",
      section: "Widths",
      label: "Width norms (women refs)",
      detail: `Zy μ ${CHAPTER5_WIDTH_NORMS.bizygomaticWomenMm.mean} · Go μ ${CHAPTER5_WIDTH_NORMS.bigonialWomenMm.mean} · IPD μ ${CHAPTER5_WIDTH_NORMS.interpupillaryMm.mean} · Interalar μ ${CHAPTER5_WIDTH_NORMS.interalarWomenMm.mean} · Commissure μ ${CHAPTER5_WIDTH_NORMS.commissureWomenMm.mean} mm`,
      level: "info"
    },
    {
      id: "go-zy-ratio",
      section: "Ratios",
      label: "Go / Zy taper",
      detail: `Go/Zy ${(goOverZy * 100).toFixed(0)}% · Zy−Go ${(zyMinusGoPct * 100).toFixed(1)}% (ideal Go≈Zy−11%; masseter flag <4%).`,
      level: masseterHypertrophyFlag || Math.abs(goOverZy - 0.89) > 0.06 ? "review" : "ok"
    },
    {
      id: "ft-zy-ratio",
      section: "Ratios",
      label: "Ft / Zy",
      detail: `Ft/Zy ${(ftOverZy * 100).toFixed(0)}% (ideal 80–85%, Δ≈16%).`,
      level: ftOverZy > 0 && (ftOverZy < 0.78 || ftOverZy > 0.9) ? "review" : "ok"
    },
    {
      id: "hw-ratio",
      section: "Ratios",
      label: "Height / bizygomatic",
      detail: `H/Zy ${heightOverZy.toFixed(2)} · Zy/H ${(zyOverHeight * 100).toFixed(0)}% (Zy≈78% of height).`,
      level: "info"
    },
    {
      id: "thirds",
      section: "Vertical",
      label: "Facial thirds + lower split",
      detail: `Upper ${upperThirdMm.toFixed(0)} · Middle ${middleThirdMm.toFixed(0)} · Lower ${lowerThirdMm.toFixed(0)} mm. Sn–St ${upperLipLengthMm.toFixed(1)} (${(lips.upperShareOfLowerThird * 100).toFixed(0)}%) · St–Me ${lowerLipLengthMm.toFixed(1)} mm (ideal 1/3 : 2/3).`,
      level:
        Math.abs(lips.upperShareOfLowerThird - 1 / 3) > 0.08 ? "review" : "ok"
    },
    {
      id: "willis",
      section: "Vertical",
      label: "Willis gauge",
      detail: `A (canthus→commissure) ${willisA.toFixed(1)} mm · B (Sn→chin) ${willisB.toFixed(1)} mm · Δ ${ratios.willisDeltaMm.toFixed(1)} mm.`,
      level: Math.abs(ratios.willisDeltaMm) > 4 ? "review" : "ok"
    },
    {
      id: "lips",
      section: "Lips",
      label: "Lip lengths (Arnett-scaled)",
      detail: `Upper ${upperLipLengthMm.toFixed(1)} mm (norm 19–22) · Lower+chin ${lowerLipLengthMm.toFixed(1)} mm (norm 38–44) · Gap ${interlabialGapMm.toFixed(1)} mm`,
      level: arnett.some(
        (item) =>
          (item.id === "upper_lip_length" || item.id === "lower_lip_length") &&
          item.status !== "within" &&
          item.status !== "unknown"
      )
        ? "review"
        : "ok"
    },
    {
      id: "mouth-iris",
      section: "Symmetry",
      label: "Medial iris / mouth width",
      detail: `Mouth reads ${mouthWidthHint}. Ideal: vertical at medial iris touches commissure at rest.`,
      level: mouthWidthHint === "proportional" ? "ok" : "review"
    },
    {
      id: "alar-line",
      section: "Symmetry",
      label: "Alar vs intercanthal",
      detail: `Nose width hint ${nasalWidthHint}. Ideal alar ≈ intercanthal (${widths.intercanthalMm.toFixed(1)} mm); alar ${widths.interalarMm.toFixed(1)} mm.`,
      level: nasalWidthHint === "average" ? "ok" : "review"
    },
    {
      id: "midline",
      section: "Symmetry",
      label: "Intercanthal midline",
      detail:
        midlineHint === "coincident"
          ? "Commissure midpoint aligns with medial-canthi midline."
          : "Possible midline deviation — verify clinically; treat unilaterally if confirmed.",
      level: midlineHint === "coincident" ? "ok" : "review"
    },
    {
      id: "jawline",
      section: "Jawline",
      label: "Jawline definition",
      detail: `Appears ${jawlineDefinition}. Cardinal sites: Zy, Go, Mel′, Me′.`,
      level: jawlineDefinition === "soft" ? "review" : "ok"
    },
    {
      id: "profile-systems",
      section: "Profile",
      label: "ABC · TVL · E-line (use L/R views)",
      detail:
        "Ideal C > A > B. TVL at Sn: nose +8–10 mm, UL +2–5, LL +0–3, soft Pog 0–4 mm short. E-line: UL 2–6 mm behind, LL 0–4 mm behind. Enable Profile ABC on profile stills.",
      level: "info"
    },
    {
      id: "nasal-risk",
      section: "Caution",
      label: "Nasal filler risk",
      detail:
        "Nasion / bridge / tip / supratip injections are described as very dangerous — vascular anatomy in Chapter 7. Keep nasal volume extremely conservative.",
      level: "review"
    },
    {
      id: "photo-protocol",
      section: "Photography",
      label: "Seven-view protocol",
      detail:
        "Above · frontal closed · parted · smile · L/R profiles (+ oblique). Level the photo before measuring; magnify for digital rulers.",
      level: "info"
    }
  ];

  return {
    mmPerUnit,
    facialHeightMm,
    lowerThirdMm,
    upperThirdMm,
    middleThirdMm,
    widths,
    lips,
    ratios,
    arnett,
    faceShapeHint,
    facialTypeHint,
    jawlineDefinition,
    midlineHint,
    mouthWidthHint,
    nasalWidthHint,
    masseterHypertrophyFlag,
    planningHints,
    examChecklist
  };
}
