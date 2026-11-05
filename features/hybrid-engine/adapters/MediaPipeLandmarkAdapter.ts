import type { FaceLandmark } from "@/features/analysis/types";

import type { FaceMeshData, LandmarkSyncData, Vector2, Vector3 } from "../core/types";

function toVector2(landmark: FaceLandmark): Vector2 {
  return { x: landmark.x, y: landmark.y };
}

function landmarkToMeshSpace(landmark: FaceLandmark): Vector3 {
  return {
    x: (landmark.x - 0.5) * 2,
    y: -(landmark.y - 0.5) * 2,
    z: landmark.z ?? 0
  };
}

function findNearestVertex(
  mesh: FaceMeshData,
  target: Vector3
): { index: number; distance: number } {
  const vertices = mesh.vertices;
  let bestIndex = 0;
  let bestDistance = Infinity;

  for (let i = 0; i < vertices.length; i += 3) {
    const dx = vertices[i] - target.x;
    const dy = vertices[i + 1] - target.y;
    const dz = vertices[i + 2] - target.z;
    const distance = dx * dx + dy * dy + dz * dz;

    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i / 3;
    }
  }

  return { index: bestIndex, distance: Math.sqrt(bestDistance) };
}

export class MediaPipeLandmarkAdapter {
  alignLandmarksToMesh(
    landmarks: FaceLandmark[],
    mesh: FaceMeshData,
    _imageWidth: number,
    _imageHeight: number
  ): LandmarkSyncData {
    const landmarks2d = landmarks.map(toVector2);
    const landmarks3d = landmarks.map(landmarkToMeshSpace);

    const meshLandmarks3d: Vector3[] = landmarks.map((landmark) => {
      const target = landmarkToMeshSpace(landmark);
      const nearest = findNearestVertex(mesh, target);
      const vi = nearest.index * 3;

      return {
        x: mesh.vertices[vi],
        y: mesh.vertices[vi + 1],
        z: mesh.vertices[vi + 2]
      };
    });

    const avgError =
      landmarks3d.reduce((sum, point, index) => {
        const meshPoint = meshLandmarks3d[index];
        return (
          sum +
          Math.hypot(
            point.x - meshPoint.x,
            point.y - meshPoint.y,
            point.z - meshPoint.z
          )
        );
      }, 0) / Math.max(landmarks3d.length, 1);

    return {
      landmarks2d,
      landmarks3d: meshLandmarks3d,
      aligned: avgError < 0.35
    };
  }

  projectMeshLandmarksTo2d(
    meshLandmarks3d: Vector3[],
    imageWidth: number,
    imageHeight: number
  ): Vector2[] {
    return meshLandmarks3d.map((point) => ({
      x: ((point.x / 2 + 0.5) * imageWidth),
      y: ((-point.y / 2 + 0.5) * imageHeight)
    }));
  }
}

export const mediaPipeLandmarkAdapter = new MediaPipeLandmarkAdapter();
