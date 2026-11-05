import type { FaceMeshData } from "../core/types";

const MAX_COMPOSITE_DIMENSION = 640;

function getFaceBounds(
  mesh: FaceMeshData,
  imageWidth: number,
  imageHeight: number
) {
  let minX = imageWidth;
  let minY = imageHeight;
  let maxX = 0;
  let maxY = 0;

  for (let i = 0; i < mesh.uvs.length; i += 2) {
    const x = mesh.uvs[i] * imageWidth;
    const y = mesh.uvs[i + 1] * imageHeight;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }

  const padX = (maxX - minX) * 0.08;
  const padY = (maxY - minY) * 0.08;

  return {
    x: Math.max(0, Math.floor(minX - padX)),
    y: Math.max(0, Math.floor(minY - padY)),
    width: Math.min(imageWidth, Math.ceil(maxX - minX + padX * 2)),
    height: Math.min(imageHeight, Math.ceil(maxY - minY + padY * 2))
  };
}

export function compositeMeshDeformation(
  source: HTMLImageElement | HTMLCanvasElement,
  baseMesh: FaceMeshData,
  deformedMesh: FaceMeshData
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return canvas;
  }

  ctx.drawImage(source, 0, 0);

  const bounds = getFaceBounds(baseMesh, source.width, source.height);
  const scale = Math.min(
    1,
    MAX_COMPOSITE_DIMENSION / Math.max(bounds.width, bounds.height)
  );
  const workWidth = Math.max(32, Math.round(bounds.width * scale));
  const workHeight = Math.max(32, Math.round(bounds.height * scale));

  const gridCols = 16;
  const gridRows = 16;
  const dispX = new Float32Array(gridCols * gridRows);
  const dispY = new Float32Array(gridCols * gridRows);

  for (let row = 0; row < gridRows; row += 1) {
    for (let col = 0; col < gridCols; col += 1) {
      const u = (bounds.x + (col / (gridCols - 1)) * bounds.width) / source.width;
      const v =
        (bounds.y + (row / (gridRows - 1)) * bounds.height) / source.height;

      let bestIndex = 0;
      let bestDistance = Infinity;

      for (let i = 0; i < baseMesh.uvs.length; i += 2) {
        const du = baseMesh.uvs[i] - u;
        const dv = baseMesh.uvs[i + 1] - v;
        const distance = du * du + dv * dv;

        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = i / 2;
        }
      }

      const bi = bestIndex * 3;
      const dx =
        (deformedMesh.vertices[bi] - baseMesh.vertices[bi]) * (source.width / 2);
      const dy =
        -(deformedMesh.vertices[bi + 1] - baseMesh.vertices[bi + 1]) *
        (source.height / 2);

      dispX[row * gridCols + col] = dx;
      dispY[row * gridCols + col] = dy;
    }
  }

  const workCanvas = document.createElement("canvas");
  workCanvas.width = workWidth;
  workCanvas.height = workHeight;
  const workCtx = workCanvas.getContext("2d");
  if (!workCtx) {
    return canvas;
  }

  workCtx.drawImage(
    source,
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height,
    0,
    0,
    workWidth,
    workHeight
  );

  const imageData = workCtx.getImageData(0, 0, workWidth, workHeight);
  const output = new ImageData(workWidth, workHeight);
  const stepX = bounds.width / (gridCols - 1);
  const stepY = bounds.height / (gridRows - 1);

  for (let y = 0; y < workHeight; y += 1) {
    for (let x = 0; x < workWidth; x += 1) {
      const imageX = bounds.x + (x / workWidth) * bounds.width;
      const imageY = bounds.y + (y / workHeight) * bounds.height;
      const gx = (imageX - bounds.x) / stepX;
      const gy = (imageY - bounds.y) / stepY;
      const col = Math.min(gridCols - 2, Math.max(0, Math.floor(gx)));
      const row = Math.min(gridRows - 2, Math.max(0, Math.floor(gy)));
      const tx = gx - col;
      const ty = gy - row;

      const i00 = row * gridCols + col;
      const i10 = i00 + 1;
      const i01 = i00 + gridCols;
      const i11 = i01 + 1;

      const offsetX =
        dispX[i00] * (1 - tx) * (1 - ty) +
        dispX[i10] * tx * (1 - ty) +
        dispX[i01] * (1 - tx) * ty +
        dispX[i11] * tx * ty;

      const offsetY =
        dispY[i00] * (1 - tx) * (1 - ty) +
        dispY[i10] * tx * (1 - ty) +
        dispY[i01] * (1 - tx) * ty +
        dispY[i11] * tx * ty;

      const srcX = Math.round(
        Math.min(workWidth - 1, Math.max(0, x - offsetX * scale))
      );
      const srcY = Math.round(
        Math.min(workHeight - 1, Math.max(0, y - offsetY * scale))
      );
      const srcIndex = (srcY * workWidth + srcX) * 4;
      const dstIndex = (y * workWidth + x) * 4;

      output.data[dstIndex] = imageData.data[srcIndex];
      output.data[dstIndex + 1] = imageData.data[srcIndex + 1];
      output.data[dstIndex + 2] = imageData.data[srcIndex + 2];
      output.data[dstIndex + 3] = imageData.data[srcIndex + 3];
    }
  }

  workCtx.putImageData(output, 0, 0);
  ctx.drawImage(workCanvas, bounds.x, bounds.y, bounds.width, bounds.height);

  return canvas;
}
