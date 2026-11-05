import type { DocumentPoint, FaceLandmark } from "@/features/analysis/types";

/**
 * Soft-tissue cephalometric points from “Dermal Fillers for Facial Harmony”
 * (frontal / profile analysis). Indices are MediaPipe Face Landmarker
 * approximations of each classical landmark.
 */
export type HarmonyPointId =
  | "Tr"
  | "Oph"
  | "G"
  | "N"
  | "AN"
  | "Sn"
  | "B"
  | "St"
  | "Gn"
  | "ME"
  | "Me"
  | "FtL"
  | "FtR"
  | "ZyL"
  | "ZyR"
  | "GoL"
  | "GoR"
  | "MelL"
  | "MelR";

export interface HarmonyPointDef {
  id: HarmonyPointId;
  abbreviation: string;
  name: string;
  description: string;
  /** One index, or several averaged for a more stable soft-tissue estimate. */
  landmarkIndices: number[];
  side: "median" | "left" | "right";
}

/**
 * Canonical mapping used for 2D frontal harmony overlay + clinical exam.
 * Lateral pairs follow subject-left / subject-right (image-left / image-right
 * on a mirrored selfie may swap visually — indices stay anatomical).
 */
export const HARMONY_POINT_DEFS: HarmonyPointDef[] = [
  {
    id: "Tr",
    abbreviation: "Tr",
    name: "Trichion",
    description: "Midline of hairline",
    landmarkIndices: [10, 151],
    side: "median"
  },
  {
    id: "Oph",
    abbreviation: "Oph",
    name: "Ophryon",
    description: "Deepest part of the frontalis / center of frontal diameter",
    landmarkIndices: [9, 8],
    side: "median"
  },
  {
    id: "G",
    abbreviation: "G′",
    name: "Glabella",
    description: "Most protuberant midpoint on the frontal bone",
    landmarkIndices: [168],
    side: "median"
  },
  {
    id: "N",
    abbreviation: "N",
    name: "Nasion",
    description: "Deepest point at the nasal root (frontonasal suture)",
    landmarkIndices: [6],
    side: "median"
  },
  {
    id: "AN",
    abbreviation: "AN",
    name: "Apex nasi",
    description: "Most anterior point on the soft tissue nose",
    landmarkIndices: [1, 4],
    side: "median"
  },
  {
    id: "Sn",
    abbreviation: "Sn",
    name: "Subnasale",
    description: "Where the nasal septum and the upper lip meet",
    landmarkIndices: [2],
    side: "median"
  },
  {
    id: "St",
    abbreviation: "St",
    name: "Stomion",
    description: "Most inferior point of the upper lip / lip contact line",
    landmarkIndices: [13, 14],
    side: "median"
  },
  {
    id: "B",
    abbreviation: "B′",
    name: "B point",
    description: "Deepest part of the mentolabial fold",
    landmarkIndices: [18, 200],
    side: "median"
  },
  {
    id: "Gn",
    abbreviation: "Gn′",
    name: "Gnathion",
    description: "Most anterior point on the chin",
    landmarkIndices: [175, 152],
    side: "median"
  },
  {
    id: "ME",
    abbreviation: "ME",
    name: "Mental eminence",
    description: "Most anterior curve of the chin soft tissue",
    landmarkIndices: [175],
    side: "median"
  },
  {
    id: "Me",
    abbreviation: "Me′",
    name: "Menton",
    description: "Lowest point on the chin (frontal or profile)",
    landmarkIndices: [152],
    side: "median"
  },
  {
    id: "FtL",
    abbreviation: "Ft",
    name: "Frontotemporal (L)",
    description: "Temporal crest at the eyebrow tail",
    landmarkIndices: [21, 54, 68],
    side: "left"
  },
  {
    id: "FtR",
    abbreviation: "Ft",
    name: "Frontotemporal (R)",
    description: "Temporal crest at the eyebrow tail",
    landmarkIndices: [251, 284, 298],
    side: "right"
  },
  {
    id: "ZyL",
    abbreviation: "Zy",
    name: "Zygion (L)",
    description: "Most lateral point of the zygomatic arch",
    landmarkIndices: [234, 127, 123],
    side: "left"
  },
  {
    id: "ZyR",
    abbreviation: "Zy",
    name: "Zygion (R)",
    description: "Most lateral point of the zygomatic arch",
    landmarkIndices: [454, 356, 352],
    side: "right"
  },
  {
    id: "GoL",
    abbreviation: "Go",
    name: "Gonion (L)",
    description: "Most posterior–inferior mandibular angle",
    // Candidates only — resolveGonion picks the true angle geometrically.
    landmarkIndices: [58, 172],
    side: "left"
  },
  {
    id: "GoR",
    abbreviation: "Go",
    name: "Gonion (R)",
    description: "Most posterior–inferior mandibular angle",
    landmarkIndices: [288, 397],
    side: "right"
  },
  {
    id: "MelL",
    abbreviation: "Mel′",
    name: "Menton lateral (L)",
    description: "Union between the chin and lateral jaw",
    landmarkIndices: [176, 149, 148],
    side: "left"
  },
  {
    id: "MelR",
    abbreviation: "Mel′",
    name: "Menton lateral (R)",
    description: "Union between the chin and lateral jaw",
    landmarkIndices: [400, 378, 377],
    side: "right"
  }
];

export type HarmonyPointMap = Partial<Record<HarmonyPointId, DocumentPoint>>;

function averagePoint(
  landmarks: FaceLandmark[] | DocumentPoint[],
  indices: number[]
): DocumentPoint | null {
  let x = 0;
  let y = 0;
  let count = 0;
  for (const index of indices) {
    const point = landmarks[index];
    if (!point) {
      continue;
    }
    x += point.x;
    y += point.y;
    count += 1;
  }
  if (count === 0) {
    return null;
  }
  return { x: x / count, y: y / count };
}

/**
 * Gonion is the mandibular angle — pick the candidate that is most
 * inferior–lateral, not an average that drifts toward the chin/jaw body.
 */
function resolveGonion(
  landmarks: FaceLandmark[] | DocumentPoint[],
  side: "left" | "right"
): DocumentPoint | null {
  const candidates =
    side === "left"
      ? [58, 172, 132, 43]
      : [288, 397, 361, 273];
  const points = candidates
    .map((index) => landmarks[index])
    .filter(Boolean) as Array<FaceLandmark | DocumentPoint>;
  if (points.length === 0) {
    return null;
  }

  const midline =
    averagePoint(landmarks, [1, 6, 168, 152])?.x ??
    points.reduce((sum, point) => sum + point.x, 0) / points.length;

  let best = points[0];
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    const lateral = Math.abs(point.x - midline);
    // Prefer low (inferior) + far from midline (posterior angle on frontal).
    const score = lateral * 1.35 + point.y;
    if (score > bestScore) {
      bestScore = score;
      best = point;
    }
  }
  return { x: best.x, y: best.y };
}

/** Resolve all harmony points from normalized or document-space landmarks. */
export function resolveHarmonyPoints(
  landmarks: FaceLandmark[] | DocumentPoint[]
): HarmonyPointMap {
  const map: HarmonyPointMap = {};
  for (const def of HARMONY_POINT_DEFS) {
    if (def.id === "GoL") {
      const point = resolveGonion(landmarks, "left");
      if (point) {
        map.GoL = point;
      }
      continue;
    }
    if (def.id === "GoR") {
      const point = resolveGonion(landmarks, "right");
      if (point) {
        map.GoR = point;
      }
      continue;
    }
    const point = averagePoint(landmarks, def.landmarkIndices);
    if (point) {
      map[def.id] = point;
    }
  }
  return map;
}

/**
 * Outer frontal harmony contour order matching the course diagram:
 * Tr → FtR → ZyR → GoR → MelR → Me → MelL → GoL → ZyL → FtL → Tr
 */
export const FRONTAL_HARMONY_CONTOUR: HarmonyPointId[] = [
  "Tr",
  "FtR",
  "ZyR",
  "GoR",
  "MelR",
  "Me",
  "MelL",
  "GoL",
  "ZyL",
  "FtL"
];

/** Median cascade used for labels / profile-style guides on a frontal still. */
export const MEDIAN_HARMONY_CHAIN: HarmonyPointId[] = [
  "Tr",
  "Oph",
  "G",
  "N",
  "AN",
  "Sn",
  "St",
  "B",
  "Gn",
  "ME",
  "Me"
];

export function contourPoints(
  map: HarmonyPointMap,
  order: HarmonyPointId[] = FRONTAL_HARMONY_CONTOUR
): DocumentPoint[] {
  const points: DocumentPoint[] = [];
  for (const id of order) {
    const point = map[id];
    if (point) {
      points.push(point);
    }
  }
  return points;
}
