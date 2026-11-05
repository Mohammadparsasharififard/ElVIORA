import Konva from "konva";

import type { FaceDetectionResult } from "@/features/analysis/types";
import { drawFrontalHarmonyOverlay } from "@/features/analysis/harmony/frontal-harmony-overlay";
import { drawProfileHarmonyOverlay } from "@/features/analysis/harmony/profile-harmony-overlay";
import { drawMeasurementOverlay } from "@/features/analysis/measurement-overlay";
import { MESH_CONNECTIONS } from "@/features/analysis/face-mesh-connections";
import {
  mapBoundingBoxToDocument,
  mapLandmarksToDocument
} from "@/features/analysis/landmark-utils";
import { fitImageToDocument } from "@/features/upload/image-layout";
import type { PortraitImage } from "@/features/upload/types";
import type { PortraitView } from "@/features/upload/types";

import type { GuideLine, Point, SelectionRect, Size } from "./types";

const GRID_SIZE = 50;
const GRID_COLOR = "#1e1e28";
const GRID_COLOR_MAJOR = "#2a2a38";
const GUIDE_COLOR = "#c5a572";

function buildGuides(documentSize: Size): GuideLine[] {
  const { width, height } = documentSize;
  const phi = 0.618;

  return [
    { id: "v-center", orientation: "vertical", position: width / 2 },
    { id: "h-center", orientation: "horizontal", position: height / 2 },
    { id: "v-third-1", orientation: "vertical", position: width / 3 },
    { id: "v-third-2", orientation: "vertical", position: (width * 2) / 3 },
    { id: "h-third-1", orientation: "horizontal", position: height / 3 },
    { id: "h-third-2", orientation: "horizontal", position: (height * 2) / 3 },
    { id: "v-golden", orientation: "vertical", position: width * phi },
    { id: "h-golden", orientation: "horizontal", position: height * phi }
  ];
}

export function drawInfiniteGrid(
  layer: Konva.Layer,
  viewportSize: Size,
  position: Point,
  scale: number
) {
  layer.destroyChildren();

  const scaledGrid = GRID_SIZE * scale;
  const offsetX = ((position.x % scaledGrid) + scaledGrid) % scaledGrid;
  const offsetY = ((position.y % scaledGrid) + scaledGrid) % scaledGrid;
  const verticalCount = Math.ceil(viewportSize.width / scaledGrid) + 2;
  const horizontalCount = Math.ceil(viewportSize.height / scaledGrid) + 2;

  for (let index = 0; index < verticalCount; index += 1) {
    const x = offsetX + index * scaledGrid - scaledGrid;
    const isMajor = Math.round(x / scaledGrid) % 5 === 0;

    layer.add(
      new Konva.Line({
        points: [x, 0, x, viewportSize.height],
        stroke: isMajor ? GRID_COLOR_MAJOR : GRID_COLOR,
        strokeWidth: isMajor ? 1 : 0.5,
        listening: false
      })
    );
  }

  for (let index = 0; index < horizontalCount; index += 1) {
    const y = offsetY + index * scaledGrid - scaledGrid;
    const isMajor = Math.round(y / scaledGrid) % 5 === 0;

    layer.add(
      new Konva.Line({
        points: [0, y, viewportSize.width, y],
        stroke: isMajor ? GRID_COLOR_MAJOR : GRID_COLOR,
        strokeWidth: isMajor ? 1 : 0.5,
        listening: false
      })
    );
  }

  layer.batchDraw();
}

export function drawDocumentContent(
  layer: Konva.Layer,
  documentSize: Size,
  portrait: PortraitImage | null,
  displayImage: CanvasImageSource | null,
  showGuides: boolean,
  faceOverlay?: {
    face: FaceDetectionResult | null;
    analysisView?: PortraitView;
    showMesh: boolean;
    showLandmarks: boolean;
    showBoundingBox: boolean;
    showMeasurements: boolean;
    showFrontalDiagram?: boolean;
    showProfileDiagram?: boolean;
    frontalDiagramImage?: HTMLImageElement | null;
    profileDiagramImage?: HTMLImageElement | null;
  }
) {
  layer.destroyChildren();

  const { width, height } = documentSize;

  layer.add(
    new Konva.Rect({
      width,
      height,
      fill: "#16161e",
      stroke: "#2a2a38",
      strokeWidth: 1,
      shadowColor: "rgba(0,0,0,0.45)",
      shadowBlur: 24,
      shadowOffset: { x: 0, y: 12 },
      cornerRadius: 8,
      listening: false
    })
  );

  if (portrait && displayImage) {
    const layout = fitImageToDocument(
      { width: portrait.width, height: portrait.height },
      documentSize
    );

    layer.add(
      new Konva.Image({
        image: displayImage,
        x: layout.x,
        y: layout.y,
        width: layout.width,
        height: layout.height,
        cornerRadius: 4,
        listening: false
      })
    );
  } else {
    layer.add(
      new Konva.Rect({
        x: 16,
        y: 16,
        width: width - 32,
        height: height - 32,
        fill: "#111118",
        stroke: "#1f2933",
        strokeWidth: 1,
        dash: [8, 8],
        cornerRadius: 6,
        listening: false
      })
    );
  }

  if (showGuides) {
    for (const guide of buildGuides(documentSize)) {
      layer.add(
        new Konva.Line({
          points:
            guide.orientation === "vertical"
              ? [guide.position, 0, guide.position, height]
              : [0, guide.position, width, guide.position],
          stroke: GUIDE_COLOR,
          strokeWidth: 1,
          dash: [6, 4],
          opacity: 0.75,
          listening: false
        })
      );
    }
  }

  if (portrait && faceOverlay?.face) {
    const layout = fitImageToDocument(
      { width: portrait.width, height: portrait.height },
      documentSize
    );
    const documentPoints = mapLandmarksToDocument(
      faceOverlay.face.landmarks,
      layout
    );

    if (faceOverlay.showMesh) {
      const meshGroup = new Konva.Group({ listening: false });

      for (const [start, end] of MESH_CONNECTIONS.tesselation) {
        const startPoint = documentPoints[start];
        const endPoint = documentPoints[end];

        if (!startPoint || !endPoint) {
          continue;
        }

        meshGroup.add(
          new Konva.Line({
            points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
            stroke: "#c5a572",
            strokeWidth: 0.6,
            opacity: 0.4,
            listening: false
          })
        );
      }

      layer.add(meshGroup);
    }

    if (faceOverlay.showBoundingBox) {
      const box = mapBoundingBoxToDocument(faceOverlay.face.boundingBox, layout);

      layer.add(
        new Konva.Rect({
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          stroke: "#22d3ee",
          strokeWidth: 1.5,
          dash: [6, 4],
          fill: "rgba(34, 211, 238, 0.06)",
          listening: false
        })
      );
    }

    if (faceOverlay.showLandmarks) {
      const landmarkGroup = new Konva.Group({ listening: false });

      for (const point of documentPoints) {
        landmarkGroup.add(
          new Konva.Circle({
            x: point.x,
            y: point.y,
            radius: 1.2,
            fill: "#fbbf24",
            opacity: 0.9,
            listening: false
          })
        );
      }

      layer.add(landmarkGroup);
    }

    if (faceOverlay.showMeasurements) {
      drawMeasurementOverlay(layer, documentPoints);
    }

    // Landmark-fitted frontal harmony (Tr/Ft/Zy/Go/Mel′/Me′), not bbox stretch.
    if (
      faceOverlay.showFrontalDiagram &&
      (faceOverlay.analysisView ?? "front") === "front"
    ) {
      drawFrontalHarmonyOverlay(layer, documentPoints);
    }

    if (
      faceOverlay.showProfileDiagram &&
      (faceOverlay.analysisView === "left_profile" ||
        faceOverlay.analysisView === "right_profile")
    ) {
      drawProfileHarmonyOverlay(
        layer,
        documentPoints,
        faceOverlay.analysisView
      );
    }
  }

  layer.batchDraw();
}

export function drawSelection(
  layer: Konva.Layer,
  selection: SelectionRect | null
) {
  layer.destroyChildren();

  if (!selection) {
    layer.batchDraw();
    return;
  }

  layer.add(
    new Konva.Rect({
      x: selection.x,
      y: selection.y,
      width: selection.width,
      height: selection.height,
      stroke: "#c5a572",
      strokeWidth: 1,
      dash: [4, 4],
      fill: "rgba(56, 189, 248, 0.08)",
      listening: false
    })
  );

  layer.batchDraw();
}

export function updateContentLayerTransform(
  layer: Konva.Layer,
  viewport: { position: Point; scale: number; rotation: number },
  documentSize: Size
) {
  const documentCenter = {
    x: documentSize.width / 2,
    y: documentSize.height / 2
  };

  layer.position({
    x: viewport.position.x + documentCenter.x * viewport.scale,
    y: viewport.position.y + documentCenter.y * viewport.scale
  });
  layer.scale({ x: viewport.scale, y: viewport.scale });
  layer.rotation(viewport.rotation);
  layer.offset(documentCenter);
  layer.batchDraw();
}
