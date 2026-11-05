import Konva from "konva";

import { FACE_LANDMARKS } from "./landmark-indices";
import type { DocumentPoint } from "./types";

const MEASUREMENT_COLOR = "#a78bfa";
const SYMMETRY_COLOR = "#34d399";
const THIRDS_COLOR = "#f472b6";
const FIFTHS_COLOR = "#fb923c";

function getPoint(
  documentPoints: DocumentPoint[],
  index: number
): DocumentPoint | null {
  return documentPoints[index] ?? null;
}

function horizontalLine(
  y: number,
  x1: number,
  x2: number,
  color: string,
  dash?: number[]
): Konva.Line {
  return new Konva.Line({
    points: [x1, y, x2, y],
    stroke: color,
    strokeWidth: 1,
    dash,
    opacity: 0.9,
    listening: false
  });
}

function verticalLine(
  x: number,
  y1: number,
  y2: number,
  color: string,
  dash?: number[]
): Konva.Line {
  return new Konva.Line({
    points: [x, y1, x, y2],
    stroke: color,
    strokeWidth: 1,
    dash,
    opacity: 0.9,
    listening: false
  });
}

export function drawMeasurementOverlay(
  layer: Konva.Layer,
  documentPoints: DocumentPoint[]
) {
  const group = new Konva.Group({ listening: false });

  const leftFace = getPoint(documentPoints, FACE_LANDMARKS.LEFT_FACE);
  const rightFace = getPoint(documentPoints, FACE_LANDMARKS.RIGHT_FACE);
  const forehead = getPoint(documentPoints, FACE_LANDMARKS.FOREHEAD_TOP);
  const glabella = getPoint(documentPoints, FACE_LANDMARKS.GLABELLA);
  const subnasale = getPoint(documentPoints, FACE_LANDMARKS.NOSE_BOTTOM);
  const chin = getPoint(documentPoints, FACE_LANDMARKS.CHIN);

  if (leftFace && rightFace && forehead && glabella && subnasale && chin) {
    const faceLeft = leftFace.x;
    const faceRight = rightFace.x;
    const faceTop = forehead.y;
    const faceBottom = chin.y;

    group.add(
      horizontalLine(glabella.y, faceLeft, faceRight, THIRDS_COLOR, [5, 4])
    );
    group.add(
      horizontalLine(subnasale.y, faceLeft, faceRight, THIRDS_COLOR, [5, 4])
    );

    const fifthPoints = [
      FACE_LANDMARKS.LEFT_FACE,
      FACE_LANDMARKS.LEFT_EYE_OUTER,
      FACE_LANDMARKS.LEFT_EYE_INNER,
      FACE_LANDMARKS.RIGHT_EYE_INNER,
      FACE_LANDMARKS.RIGHT_EYE_OUTER,
      FACE_LANDMARKS.RIGHT_FACE
    ];

    for (const index of fifthPoints) {
      const point = getPoint(documentPoints, index);
      if (point) {
        group.add(
          verticalLine(point.x, faceTop, faceBottom, FIFTHS_COLOR, [4, 4])
        );
      }
    }
  }

  const midlineAnchors = [
    FACE_LANDMARKS.NOSE_TIP,
    FACE_LANDMARKS.GLABELLA,
    FACE_LANDMARKS.NOSE_BRIDGE,
    FACE_LANDMARKS.CHIN
  ];

  const midlineX =
    midlineAnchors.reduce((sum, index) => {
      const point = getPoint(documentPoints, index);
      return point ? sum + point.x : sum;
    }, 0) / midlineAnchors.length;

  if (forehead && chin) {
    group.add(
      verticalLine(
        midlineX,
        forehead.y,
        chin.y,
        SYMMETRY_COLOR,
        [8, 4]
      )
    );
  }

  // Clinical exam widths (interpupillary / intercanthal / commissure).
  const leftEyeOuter = getPoint(documentPoints, FACE_LANDMARKS.LEFT_EYE_OUTER);
  const leftEyeInner = getPoint(documentPoints, FACE_LANDMARKS.LEFT_EYE_INNER);
  const rightEyeOuter = getPoint(documentPoints, FACE_LANDMARKS.RIGHT_EYE_OUTER);
  const rightEyeInner = getPoint(documentPoints, FACE_LANDMARKS.RIGHT_EYE_INNER);
  const leftMouth = getPoint(documentPoints, FACE_LANDMARKS.LEFT_MOUTH);
  const rightMouth = getPoint(documentPoints, FACE_LANDMARKS.RIGHT_MOUTH);
  const clinicalColor = "#c5a572";

  if (leftEyeOuter && leftEyeInner && rightEyeOuter && rightEyeInner) {
    const leftPupil = {
      x: (leftEyeOuter.x + leftEyeInner.x) / 2,
      y: (leftEyeOuter.y + leftEyeInner.y) / 2
    };
    const rightPupil = {
      x: (rightEyeOuter.x + rightEyeInner.x) / 2,
      y: (rightEyeOuter.y + rightEyeInner.y) / 2
    };
    group.add(
      new Konva.Line({
        points: [leftPupil.x, leftPupil.y, rightPupil.x, rightPupil.y],
        stroke: clinicalColor,
        strokeWidth: 1.25,
        opacity: 0.85,
        listening: false
      })
    );
    group.add(
      new Konva.Line({
        points: [
          leftEyeInner.x,
          leftEyeInner.y,
          rightEyeInner.x,
          rightEyeInner.y
        ],
        stroke: clinicalColor,
        strokeWidth: 1,
        dash: [3, 3],
        opacity: 0.7,
        listening: false
      })
    );
  }

  if (leftMouth && rightMouth) {
    group.add(
      new Konva.Line({
        points: [leftMouth.x, leftMouth.y, rightMouth.x, rightMouth.y],
        stroke: clinicalColor,
        strokeWidth: 1,
        opacity: 0.75,
        listening: false
      })
    );
  }

  const goldenPairs: Array<[number, number]> = [
    [FACE_LANDMARKS.FOREHEAD_TOP, FACE_LANDMARKS.CHIN],
    [FACE_LANDMARKS.LEFT_FACE, FACE_LANDMARKS.RIGHT_FACE],
    [FACE_LANDMARKS.LEFT_MOUTH, FACE_LANDMARKS.RIGHT_MOUTH]
  ];

  for (const [start, end] of goldenPairs) {
    const startPoint = getPoint(documentPoints, start);
    const endPoint = getPoint(documentPoints, end);

    if (startPoint && endPoint) {
      group.add(
        new Konva.Line({
          points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
          stroke: MEASUREMENT_COLOR,
          strokeWidth: 1,
          opacity: 0.65,
          listening: false
        })
      );
    }
  }

  layer.add(group);
}
