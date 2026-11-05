import type { FaceMeshData, HeroCamera } from "../../core/types";

/**
 * Projection from the fitted mesh into the hero photograph.
 *
 * The multi-view fit solves a rigid transform from the exported canonical mesh
 * into the hero view's pose, plus that view's weak-perspective camera and crop
 * box. Composing them maps any vertex — including one the user has just moved —
 * to a pixel in the patient's actual photo.
 */

export interface ProjectedVertices {
  /** Interleaved x, y in photo pixels. */
  pixels: Float32Array;
  /** Camera-space depth per vertex; larger is nearer. */
  depth: Float32Array;
}

export function projectMeshToPhoto(
  mesh: FaceMeshData,
  camera: HeroCamera
): ProjectedVertices {
  const vertexCount = mesh.vertices.length / 3;
  const pixels = new Float32Array(vertexCount * 2);
  const depth = new Float32Array(vertexCount);

  const r = camera.rotation;
  const t = camera.translation;
  const scale = camera.scale;
  const [orthoScale, translateX, translateY] = camera.cam;
  const { left, top, size } = camera.crop;

  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    const i = vertex * 3;
    const x = mesh.vertices[i];
    const y = mesh.vertices[i + 1];
    const z = mesh.vertices[i + 2];

    // Canonical -> hero pose.
    const px = scale * (r[0] * x + r[1] * y + r[2] * z) + t[0];
    const py = scale * (r[3] * x + r[4] * y + r[5] * z) + t[1];
    const pz = scale * (r[6] * x + r[7] * y + r[8] * z) + t[2];

    // Weak-perspective camera into normalised crop space, y down.
    const normalizedX = orthoScale * (px + translateX);
    const normalizedY = -orthoScale * (py + translateY);

    pixels[vertex * 2] = left + (normalizedX + 1) * 0.5 * size;
    pixels[vertex * 2 + 1] = top + (normalizedY + 1) * 0.5 * size;
    depth[vertex] = pz;
  }

  return { pixels, depth };
}

/** Largest movement in photo pixels, useful for skipping no-op renders. */
export function maxPixelDisplacement(
  base: ProjectedVertices,
  deformed: ProjectedVertices
): number {
  let largest = 0;
  for (let i = 0; i < base.pixels.length; i += 2) {
    const dx = deformed.pixels[i] - base.pixels[i];
    const dy = deformed.pixels[i + 1] - base.pixels[i + 1];
    const distance = Math.hypot(dx, dy);
    if (distance > largest) {
      largest = distance;
    }
  }
  return largest;
}
