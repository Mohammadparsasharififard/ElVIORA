import type { FaceLandmark } from "@/features/analysis/types";
import { getFaceBBoxPixels } from "@/features/analysis/landmark-utils";

import type { FaceMeshData, ReconstructionInput, ReconstructionResult } from "../core/types";
import type { IReconstructionAdapter } from "./IReconstructionAdapter";

const GRID_COLS = 48;
const GRID_ROWS = 64;

// UV convention: u = nu, v = nv (canvas top-left origin).
// Vertex Y is negated for Three.js; ThreeSceneManager sets texture.flipY = false.

function buildGridMesh(
  image: HTMLImageElement | HTMLCanvasElement,
  landmarks?: FaceLandmark[]
): FaceMeshData {
  const width = image.width;
  const height = image.height;

  let minX = width * 0.2;
  let maxX = width * 0.8;
  let minY = height * 0.1;
  let maxY = height * 0.95;

  if (landmarks && landmarks.length > 0) {
    const bbox = getFaceBBoxPixels(landmarks, width, height);
    const padX = bbox.width * 0.12;
    const padY = bbox.height * 0.08;
    minX = Math.max(0, bbox.minX - padX);
    maxX = Math.min(width, bbox.maxX + padX);
    minY = Math.max(0, bbox.minY - padY);
    maxY = Math.min(height, bbox.maxY + padY);
  }

  const vertexCount = GRID_COLS * GRID_ROWS;
  const vertices = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = new Uint32Array((GRID_COLS - 1) * (GRID_ROWS - 1) * 6);

  const depthAt = (u: number, v: number): number => {
    if (!landmarks || landmarks.length === 0) {
      const dist = Math.hypot(u - 0.5, v - 0.5);
      return Math.max(0, 0.12 - dist * 0.25);
    }

    let minDist = Infinity;
    landmarks.forEach((landmark) => {
      const d = Math.hypot(u - landmark.x, v - landmark.y);
      if (d < minDist) {
        minDist = d;
      }
    });

    return Math.max(0, 0.15 - minDist * 1.8);
  };

  let vertexIndex = 0;
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      const u = col / (GRID_COLS - 1);
      const v = row / (GRID_ROWS - 1);
      const px = minX + u * (maxX - minX);
      const py = minY + v * (maxY - minY);
      const nu = px / width;
      const nv = py / height;

      vertices[vertexIndex * 3] = (nu - 0.5) * 2;
      vertices[vertexIndex * 3 + 1] = -(nv - 0.5) * 2;
      vertices[vertexIndex * 3 + 2] = depthAt(nu, nv);

      uvs[vertexIndex * 2] = nu;
      uvs[vertexIndex * 2 + 1] = nv;

      vertexIndex += 1;
    }
  }

  let indexOffset = 0;
  for (let row = 0; row < GRID_ROWS - 1; row += 1) {
    for (let col = 0; col < GRID_COLS - 1; col += 1) {
      const topLeft = row * GRID_COLS + col;
      const topRight = topLeft + 1;
      const bottomLeft = topLeft + GRID_COLS;
      const bottomRight = bottomLeft + 1;

      indices[indexOffset] = topLeft;
      indices[indexOffset + 1] = bottomLeft;
      indices[indexOffset + 2] = topRight;
      indices[indexOffset + 3] = topRight;
      indices[indexOffset + 4] = bottomLeft;
      indices[indexOffset + 5] = bottomRight;
      indexOffset += 6;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.drawImage(image, 0, 0, width, height);
  }

  return {
    vertices,
    uvs,
    indices,
    texture: canvas
  };
}

export class ProceduralFaceWrapper implements IReconstructionAdapter {
  readonly name = "ProceduralFaceWrapper";

  async reconstruct(
    input: ReconstructionInput
  ): Promise<ReconstructionResult | null> {
    let mesh = buildGridMesh(
      input.image,
      input.landmarks as FaceLandmark[] | undefined
    );

    const sideViews = ["left_profile", "right_profile"] as const;
    const sideCount = sideViews.filter((view) => input.views?.[view]).length;
    if (sideCount > 0) {
      const vertices = mesh.vertices;
      for (let i = 2; i < vertices.length; i += 3) {
        if (Math.abs(vertices[i]) < 0.2) {
          vertices[i] += 0.02 * sideCount;
        }
      }
      mesh = { ...mesh, vertices: vertices.slice() };
    }

    return {
      mesh,
      sourceImageUrl:
        input.image instanceof HTMLCanvasElement
          ? input.image.toDataURL()
          : input.image.src,
      reconstructedAt: Date.now()
    };
  }
}
