import Konva from "konva";

import type { DocumentPoint, FaceLandmark } from "@/features/analysis/types";

import {
  resolveHarmonyPoints,
  type HarmonyPointMap
} from "./harmony-landmarks";

const LINE_COLOR = "#4ade80";
const REF_COLOR = "#e8e8e8";
const LABEL_COLOR = "#f8fafc";

type ProfileView = "left_profile" | "right_profile";

/**
 * MediaPipe is frontal-biased. On a true profile still, refine soft-tissue
 * points from the silhouette extreme so ABC segments track the face outline.
 */
function resolveProfileGuidePoints(
  landmarks: FaceLandmark[] | DocumentPoint[],
  view: ProfileView
): HarmonyPointMap {
  const base = resolveHarmonyPoints(landmarks);
  if (landmarks.length < 8) {
    return base;
  }

  const points = landmarks as Array<{ x: number; y: number }>;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  const height = Math.max(1, maxY - minY);
  const preferLeft = view === "left_profile";

  const extremeInBand = (y0: number, y1: number): DocumentPoint | null => {
    let best: DocumentPoint | null = null;
    let bestScore = preferLeft
      ? Number.POSITIVE_INFINITY
      : Number.NEGATIVE_INFINITY;
    for (const point of points) {
      if (point.y < y0 || point.y > y1) {
        continue;
      }
      if (preferLeft ? point.x < bestScore : point.x > bestScore) {
        bestScore = point.x;
        best = { x: point.x, y: point.y };
      }
    }
    return best;
  };

  const top = extremeInBand(minY, minY + height * 0.18) ?? base.Tr;
  const brow = extremeInBand(minY + height * 0.18, minY + height * 0.32);
  const nose = extremeInBand(minY + height * 0.32, minY + height * 0.52);
  const mid = extremeInBand(minY + height * 0.48, minY + height * 0.62);
  const chin = extremeInBand(minY + height * 0.72, maxY);

  if (top) {
    base.Tr = top;
  }
  if (brow) {
    base.G = brow;
    base.Oph = brow;
  }
  if (nose) {
    base.AN = nose;
    if (!base.N) {
      base.N = {
        x: (brow?.x ?? nose.x) * 0.55 + nose.x * 0.45,
        y: (brow?.y ?? nose.y) * 0.55 + nose.y * 0.45
      };
    }
  }
  if (mid) {
    base.Sn = mid;
  }
  if (chin) {
    base.Gn = chin;
    base.Me = chin;
    base.ME = chin;
  }

  return base;
}

/**
 * Profile ABC guide from the course diagram:
 * A — mid-face / nasal projection to the facial vertical
 * B — forehead / glabellar segment
 * C — chin / lower-face segment
 *
 * Fitted to soft-tissue points on a left or right profile still.
 */
export function drawProfileHarmonyOverlay(
  layer: Konva.Layer,
  documentPoints: DocumentPoint[],
  view: ProfileView
) {
  const map = resolveProfileGuidePoints(documentPoints, view);
  const tr = map.Tr;
  const g = map.G ?? map.Oph;
  const n = map.N;
  const an = map.AN;
  const sn = map.Sn;
  const pog = map.Gn ?? map.ME ?? map.Me;
  const me = map.Me;

  if (!g || !sn || !pog) {
    return;
  }

  const group = new Konva.Group({ listening: false });

  // True vertical through subnasale (course-style facial vertical).
  const topY = Math.min(tr?.y ?? g.y, g.y) - 24;
  const bottomY = (me?.y ?? pog.y) + 28;
  group.add(
    new Konva.Line({
      points: [sn.x, topY, sn.x, bottomY],
      stroke: REF_COLOR,
      strokeWidth: 1,
      dash: [5, 4],
      opacity: 0.55,
      listening: false
    })
  );

  const facePlane = [
    tr ?? g,
    g,
    n ?? g,
    an ?? sn,
    sn,
    pog,
    me ?? pog
  ];
  const faceFlat: number[] = [];
  for (const point of facePlane) {
    faceFlat.push(point.x, point.y);
  }
  group.add(
    new Konva.Line({
      points: faceFlat,
      stroke: REF_COLOR,
      strokeWidth: 1.25,
      opacity: 0.45,
      listening: false
    })
  );

  // Segment B: forehead / glabella to vertical.
  addSegment(group, "B", g, { x: sn.x, y: g.y }, view);
  // Segment A: nasal tip / midface to vertical.
  if (an) {
    addSegment(group, "A", an, { x: sn.x, y: an.y }, view);
  } else {
    addSegment(
      group,
      "A",
      sn,
      { x: sn.x + (view === "left_profile" ? -20 : 20), y: sn.y },
      view
    );
  }
  // Segment C: chin to vertical.
  addSegment(group, "C", pog, { x: sn.x, y: pog.y }, view);

  labelPoint(group, "G′", g);
  if (n) labelPoint(group, "N", n);
  if (an) labelPoint(group, "AN", an);
  labelPoint(group, "Sn", sn);
  labelPoint(group, "Gn′", pog);
  if (me) labelPoint(group, "Me′", me);

  layer.add(group);
}

function addSegment(
  group: Konva.Group,
  label: string,
  from: DocumentPoint,
  to: DocumentPoint,
  view: ProfileView
) {
  group.add(
    new Konva.Line({
      points: [from.x, from.y, to.x, to.y],
      stroke: LINE_COLOR,
      strokeWidth: 1.75,
      opacity: 0.9,
      listening: false
    })
  );
  group.add(
    new Konva.Circle({
      x: from.x,
      y: from.y,
      radius: 3,
      stroke: LINE_COLOR,
      strokeWidth: 1,
      dash: [2, 2],
      listening: false
    })
  );

  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  const nudge = view === "left_profile" ? -10 : 6;
  group.add(
    new Konva.Text({
      x: midX + nudge,
      y: midY - 8,
      text: label,
      fontSize: 7,
      fontStyle: "bold",
      fill: LINE_COLOR,
      stroke: "rgba(0,0,0,0.55)",
      strokeWidth: 0.35,
      listening: false
    })
  );
}

function labelPoint(group: Konva.Group, text: string, point: DocumentPoint) {
  group.add(
    new Konva.Text({
      x: point.x + 5,
      y: point.y - 9,
      text,
      fontSize: 6,
      fontStyle: "bold",
      fill: LABEL_COLOR,
      stroke: "rgba(0,0,0,0.6)",
      strokeWidth: 0.3,
      listening: false
    })
  );
}
