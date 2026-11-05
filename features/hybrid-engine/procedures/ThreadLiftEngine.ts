import type { FaceMeshData, ThreadLiftVector, Vector3 } from "../core/types";
import { cloneMesh, computeVertexNormals, smoothFalloff } from "./mesh-utils";

/**
 * Thread lift as an anchored deformation.
 *
 * A suspension thread grabs tissue at its distal end and pulls it toward a
 * fixation point, while the tissue around the fixation stays put. Modelling it
 * as "translate everything within a radius", which is what the previous
 * implementation did, moves the anchor along with the tissue and produces a
 * slide rather than a lift.
 *
 * Here the fixation point and a ring of surrounding vertices are pinned, the
 * grab point is displaced, and a thin-plate spline interpolates between them, so
 * the surface stretches the way tissue does.
 */

const MAX_THREAD_LIFT_MM = 6;
const ANCHOR_RING_COUNT = 8;
const ANCHOR_RING_SCALE = 2.0;
const INFLUENCE_SCALE = 2.4;
const TPS_REGULARIZATION = 1e-6;

interface TpsSolution {
  controlPoints: Vector3[];
  weights: [number[], number[], number[]];
  affine: [number[], number[], number[]];
}

function solveLinearSystem(matrix: number[][], values: number[]): number[] {
  const n = values.length;
  const augmented = matrix.map((row, index) => [...row, values[index]]);

  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(augmented[row][col]) > Math.abs(augmented[pivot][col])) {
        pivot = row;
      }
    }

    const temp = augmented[col];
    augmented[col] = augmented[pivot];
    augmented[pivot] = temp;

    const divisor = augmented[col][col] || 1e-8;
    for (let row = col + 1; row < n; row += 1) {
      const factor = augmented[row][col] / divisor;
      for (let j = col; j <= n; j += 1) {
        augmented[row][j] -= factor * augmented[col][j];
      }
    }
  }

  const solution = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row -= 1) {
    let sum = augmented[row][n];
    for (let col = row + 1; col < n; col += 1) {
      sum -= augmented[row][col] * solution[col];
    }
    solution[row] = sum / (augmented[row][row] || 1e-8);
  }

  return solution;
}

function radialBasis(distance: number): number {
  return distance > 0 ? distance * distance * Math.log(distance) : 0;
}

function solveTps(
  sourcePoints: Vector3[],
  targetPoints: Vector3[]
): TpsSolution | null {
  const n = sourcePoints.length;
  if (n === 0 || n !== targetPoints.length) {
    return null;
  }

  // [K P; P' 0] [w; a] = [delta; 0], with P rows of [1, x, y, z].
  const size = n + 4;
  const matrix: number[][] = Array.from({ length: size }, () =>
    new Array(size).fill(0)
  );

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const distance = Math.hypot(
        sourcePoints[i].x - sourcePoints[j].x,
        sourcePoints[i].y - sourcePoints[j].y,
        sourcePoints[i].z - sourcePoints[j].z
      );
      matrix[i][j] = radialBasis(distance);
    }
    matrix[i][i] += TPS_REGULARIZATION;

    const row = [1, sourcePoints[i].x, sourcePoints[i].y, sourcePoints[i].z];
    for (let k = 0; k < 4; k += 1) {
      matrix[i][n + k] = row[k];
      matrix[n + k][i] = row[k];
    }
  }

  const axes: Array<keyof Vector3> = ["x", "y", "z"];
  const weights: number[][] = [];
  const affine: number[][] = [];

  for (const axis of axes) {
    const delta = targetPoints.map(
      (target, index) => target[axis] - sourcePoints[index][axis]
    );
    const solution = solveLinearSystem(matrix, [...delta, 0, 0, 0, 0]);
    weights.push(solution.slice(0, n));
    affine.push(solution.slice(n));
  }

  return {
    controlPoints: sourcePoints,
    weights: weights as [number[], number[], number[]],
    affine: affine as [number[], number[], number[]]
  };
}

function evaluateTps(solution: TpsSolution, point: Vector3): Vector3 {
  const displacement = [0, 0, 0];

  for (let axis = 0; axis < 3; axis += 1) {
    const affine = solution.affine[axis];
    displacement[axis] =
      affine[0] + affine[1] * point.x + affine[2] * point.y + affine[3] * point.z;
  }

  solution.controlPoints.forEach((control, index) => {
    const basis = radialBasis(
      Math.hypot(point.x - control.x, point.y - control.y, point.z - control.z)
    );
    if (basis === 0) {
      return;
    }
    for (let axis = 0; axis < 3; axis += 1) {
      displacement[axis] += solution.weights[axis][index] * basis;
    }
  });

  return { x: displacement[0], y: displacement[1], z: displacement[2] };
}

/**
 * Ring of pinned vertices around the grab point.
 *
 * Snapping to real vertices matters: pinning a point that floats off the surface
 * lets the spline pull the skin toward it.
 */
function buildAnchorRing(
  mesh: FaceMeshData,
  center: Vector3,
  direction: Vector3,
  radius: number
): Vector3[] {
  const axisLength = Math.hypot(direction.x, direction.y, direction.z) || 1;
  const axis = {
    x: direction.x / axisLength,
    y: direction.y / axisLength,
    z: direction.z / axisLength
  };

  // Any two vectors perpendicular to the pull axis.
  const helper =
    Math.abs(axis.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const u = {
    x: axis.y * helper.z - axis.z * helper.y,
    y: axis.z * helper.x - axis.x * helper.z,
    z: axis.x * helper.y - axis.y * helper.x
  };
  const uLength = Math.hypot(u.x, u.y, u.z) || 1;
  u.x /= uLength;
  u.y /= uLength;
  u.z /= uLength;
  const v = {
    x: axis.y * u.z - axis.z * u.y,
    y: axis.z * u.x - axis.x * u.z,
    z: axis.x * u.y - axis.y * u.x
  };

  const anchors: Vector3[] = [];
  const vertices = mesh.vertices;

  for (let step = 0; step < ANCHOR_RING_COUNT; step += 1) {
    const angle = (step / ANCHOR_RING_COUNT) * Math.PI * 2;
    const targetX =
      center.x + (u.x * Math.cos(angle) + v.x * Math.sin(angle)) * radius;
    const targetY =
      center.y + (u.y * Math.cos(angle) + v.y * Math.sin(angle)) * radius;
    const targetZ =
      center.z + (u.z * Math.cos(angle) + v.z * Math.sin(angle)) * radius;

    let bestIndex = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < vertices.length; i += 3) {
      const distance =
        (vertices[i] - targetX) ** 2 +
        (vertices[i + 1] - targetY) ** 2 +
        (vertices[i + 2] - targetZ) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }

    if (bestIndex >= 0) {
      anchors.push({
        x: vertices[bestIndex],
        y: vertices[bestIndex + 1],
        z: vertices[bestIndex + 2]
      });
    }
  }

  return anchors;
}

export class ThreadLiftEngine {
  applyVector(mesh: FaceMeshData, vector: ThreadLiftVector): FaceMeshData {
    const length = Math.hypot(
      vector.direction.x,
      vector.direction.y,
      vector.direction.z
    );
    const direction =
      length > 0
        ? {
            x: vector.direction.x / length,
            y: vector.direction.y / length,
            z: vector.direction.z / length
          }
        : { x: 0, y: 1, z: 0 };

    const radius = 0.18 * (0.5 + vector.elasticity / 100);
    const mmPerUnit = mesh.mmPerUnit;
    const amount = mmPerUnit
      ? (MAX_THREAD_LIFT_MM * (vector.strength / 100) * (vector.naturalness / 100)) /
        mmPerUnit
      : vector.strength * 0.02 * (vector.naturalness / 100);

    if (amount === 0) {
      return mesh;
    }

    // The exit end grabs tissue; the entry end is the fixation and stays put.
    const grab = vector.exit;
    const anchors = buildAnchorRing(
      mesh,
      grab,
      direction,
      radius * ANCHOR_RING_SCALE
    );

    const sources: Vector3[] = [grab, vector.entry, ...anchors];
    const targets: Vector3[] = [
      {
        x: grab.x + direction.x * amount,
        y: grab.y + direction.y * amount,
        z: grab.z + direction.z * amount
      },
      vector.entry,
      ...anchors
    ];

    const solution = solveTps(sources, targets);
    if (!solution) {
      return mesh;
    }

    const result = cloneMesh(mesh);
    const vertices = result.vertices;
    const influence = radius * INFLUENCE_SCALE;

    for (let i = 0; i < vertices.length; i += 3) {
      const point = { x: vertices[i], y: vertices[i + 1], z: vertices[i + 2] };
      // A thin-plate spline is global and its basis grows with distance, so the
      // result is windowed to keep a cheek lift out of the scalp.
      const window = smoothFalloff(
        Math.hypot(point.x - grab.x, point.y - grab.y, point.z - grab.z),
        influence
      );
      if (window <= 0) {
        continue;
      }

      const displacement = evaluateTps(solution, point);
      vertices[i] += displacement.x * window;
      vertices[i + 1] += displacement.y * window;
      vertices[i + 2] += displacement.z * window;
    }

    result.normals = computeVertexNormals(result);
    return result;
  }

  applyTps(
    mesh: FaceMeshData,
    sourcePoints: Vector3[],
    targetPoints: Vector3[]
  ): FaceMeshData {
    const solution = solveTps(sourcePoints, targetPoints);
    if (!solution) {
      return mesh;
    }

    const result = cloneMesh(mesh);
    const vertices = result.vertices;

    for (let i = 0; i < vertices.length; i += 3) {
      const displacement = evaluateTps(solution, {
        x: vertices[i],
        y: vertices[i + 1],
        z: vertices[i + 2]
      });
      vertices[i] += displacement.x;
      vertices[i + 1] += displacement.y;
      vertices[i + 2] += displacement.z;
    }

    result.normals = computeVertexNormals(result);
    return result;
  }

  applyAll(mesh: FaceMeshData, vectors: ThreadLiftVector[]): FaceMeshData {
    return vectors.reduce(
      (current, vector) => this.applyVector(current, vector),
      mesh
    );
  }
}

export const threadLiftEngine = new ThreadLiftEngine();
