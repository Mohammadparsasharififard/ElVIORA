import Konva from "konva";

import type { DocumentPoint } from "@/features/analysis/types";

import {
  FRONTAL_HARMONY_CONTOUR,
  HARMONY_POINT_DEFS,
  MEDIAN_HARMONY_CHAIN,
  contourPoints,
  resolveHarmonyPoints,
  type HarmonyPointId
} from "./harmony-landmarks";

const OUTLINE_COLOR = "#e11d48";
const POINT_COLOR = "#4ade80";
const MEDIAN_COLOR = "#fbbf24";
const LABEL_COLOR = "#f8fafc";

/**
 * Draws the frontal harmony guide fitted to live cephalometric points
 * (Tr, Ft, Zy, Go, Mel′, Me′ + median cascade), not the face bounding box.
 */
export function drawFrontalHarmonyOverlay(
  layer: Konva.Layer,
  documentPoints: DocumentPoint[]
) {
  const map = resolveHarmonyPoints(documentPoints);
  const outline = contourPoints(map, FRONTAL_HARMONY_CONTOUR);
  if (outline.length < 6) {
    return;
  }

  const group = new Konva.Group({ listening: false });

  const flat: number[] = [];
  for (const point of outline) {
    flat.push(point.x, point.y);
  }

  group.add(
    new Konva.Line({
      points: flat,
      closed: true,
      stroke: OUTLINE_COLOR,
      strokeWidth: 2,
      opacity: 0.9,
      lineJoin: "round",
      listening: false
    })
  );

  // Trichion tick (median hairline cue from the course diagram).
  const tr = map.Tr;
  if (tr) {
    group.add(
      new Konva.Line({
        points: [tr.x, tr.y - 14, tr.x, tr.y + 10],
        stroke: OUTLINE_COLOR,
        strokeWidth: 1.5,
        opacity: 0.85,
        listening: false
      })
    );
  }

  // Median cascade (Tr → … → Me′) for harmony reading on a frontal still.
  const medianFlat: number[] = [];
  for (const id of MEDIAN_HARMONY_CHAIN) {
    const point = map[id];
    if (point) {
      medianFlat.push(point.x, point.y);
    }
  }
  if (medianFlat.length >= 4) {
    group.add(
      new Konva.Line({
        points: medianFlat,
        stroke: MEDIAN_COLOR,
        strokeWidth: 1,
        dash: [4, 4],
        opacity: 0.55,
        listening: false
      })
    );
  }

  const labeled = new Set<HarmonyPointId>([
    ...FRONTAL_HARMONY_CONTOUR,
    "Oph",
    "G",
    "N",
    "AN",
    "Sn",
    "St",
    "B",
    "Gn"
  ]);

  for (const def of HARMONY_POINT_DEFS) {
    if (!labeled.has(def.id)) {
      continue;
    }
    const point = map[def.id];
    if (!point) {
      continue;
    }

    const isContour = FRONTAL_HARMONY_CONTOUR.includes(def.id);
    group.add(
      new Konva.Circle({
        x: point.x,
        y: point.y,
        radius: isContour ? 3.25 : 2.25,
        stroke: isContour ? POINT_COLOR : MEDIAN_COLOR,
        strokeWidth: 1,
        dash: [2, 2],
        fill: "rgba(0,0,0,0.15)",
        opacity: 0.95,
        listening: false
      })
    );

    const offsetX =
      def.side === "left" ? -14 : def.side === "right" ? 6 : -5;
    const offsetY = def.side === "median" ? -10 : -3;

    group.add(
      new Konva.Text({
        x: point.x + offsetX,
        y: point.y + offsetY,
        text: def.abbreviation,
        fontSize: 6,
        fontStyle: "bold",
        fill: LABEL_COLOR,
        stroke: "rgba(0,0,0,0.65)",
        strokeWidth: 0.3,
        opacity: 0.9,
        listening: false
      })
    );
  }

  layer.add(group);
}
