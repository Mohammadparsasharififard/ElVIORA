import type { Point, SelectionRect, Size, ViewportState } from "./types";

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 5;
export const ZOOM_STEP = 1.12;

export const DOCUMENT_SIZE: Size = { width: 540, height: 720 };

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

export function clampRotation(rotation: number): number {
  const normalized = rotation % 360;
  return normalized < 0 ? normalized + 360 : normalized;
}

export function zoomAtPoint(
  viewport: ViewportState,
  nextScale: number,
  pivot: Point
): ViewportState {
  const scale = clampScale(nextScale);
  const ratio = scale / viewport.scale;

  return {
    ...viewport,
    scale,
    position: {
      x: pivot.x - (pivot.x - viewport.position.x) * ratio,
      y: pivot.y - (pivot.y - viewport.position.y) * ratio
    }
  };
}

export function panBy(viewport: ViewportState, delta: Point): ViewportState {
  return {
    ...viewport,
    position: {
      x: viewport.position.x + delta.x,
      y: viewport.position.y + delta.y
    }
  };
}

export function getDocumentCenter(viewportSize: Size): Point {
  return {
    x: viewportSize.width / 2,
    y: viewportSize.height / 2
  };
}

export function getInitialViewport(viewportSize: Size): ViewportState {
  const scale = Math.min(
    (viewportSize.width * 0.55) / DOCUMENT_SIZE.width,
    (viewportSize.height * 0.75) / DOCUMENT_SIZE.height,
    1
  );

  return {
    scale,
    position: {
      x: (viewportSize.width - DOCUMENT_SIZE.width * scale) / 2,
      y: (viewportSize.height - DOCUMENT_SIZE.height * scale) / 2
    },
    rotation: 0
  };
}

export function normalizeSelectionRect(
  start: Point,
  end: Point
): SelectionRect | null {
  const width = end.x - start.x;
  const height = end.y - start.y;

  if (Math.abs(width) < 4 && Math.abs(height) < 4) {
    return null;
  }

  return {
    x: width < 0 ? end.x : start.x,
    y: height < 0 ? end.y : start.y,
    width: Math.abs(width),
    height: Math.abs(height)
  };
}

export function formatZoom(scale: number): string {
  return `${Math.round(scale * 100)}%`;
}

export function formatRotation(rotation: number): string {
  return `${Math.round(rotation)}°`;
}

/** Sensitivity for trackpad pinch-zoom (ctrl/meta + wheel). */
export const TRACKPAD_ZOOM_INTENSITY = 0.008;

export function getPinchZoomFactor(deltaY: number): number {
  return Math.exp(-deltaY * TRACKPAD_ZOOM_INTENSITY);
}

export function isPinchZoomWheel(event: WheelEvent): boolean {
  return event.ctrlKey || event.metaKey;
}

export function isTrackpadPixelScroll(event: WheelEvent): boolean {
  return event.deltaMode === WheelEvent.DOM_DELTA_PIXEL && !isPinchZoomWheel(event);
}

export function getMouseWheelZoomFactor(deltaY: number): number {
  return deltaY > 0 ? 1 / ZOOM_STEP : ZOOM_STEP;
}

export function getWheelPanDelta(event: WheelEvent): Point {
  return {
    x: -event.deltaX,
    y: -event.deltaY
  };
}
