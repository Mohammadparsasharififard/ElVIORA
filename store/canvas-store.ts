import { create } from "zustand";

import {
  clampRotation,
  clampScale,
  DOCUMENT_SIZE,
  getInitialViewport,
  panBy,
  zoomAtPoint
} from "@/features/editor/canvas/canvas-utils";
import type {
  Point,
  SelectionRect,
  Size,
  ViewportState
} from "@/features/editor/canvas/types";

interface CanvasState {
  viewport: ViewportState;
  viewportSize: Size;
  showGuides: boolean;
  selection: SelectionRect | null;
  isPanning: boolean;
  documentSize: Size;
  initializeViewport: (viewportSize: Size) => void;
  setViewportSize: (viewportSize: Size) => void;
  setScale: (scale: number, pivot?: Point) => void;
  zoomBy: (factor: number, pivot?: Point) => void;
  setPosition: (position: Point) => void;
  panBy: (delta: Point) => void;
  setRotation: (rotation: number) => void;
  rotateBy: (delta: number) => void;
  resetViewport: () => void;
  fitToScreen: () => void;
  toggleGuides: () => void;
  setSelection: (selection: SelectionRect | null) => void;
  setIsPanning: (isPanning: boolean) => void;
}

function getPivot(state: CanvasState, pivot?: Point): Point {
  if (pivot) {
    return pivot;
  }

  return {
    x: state.viewportSize.width / 2,
    y: state.viewportSize.height / 2
  };
}

export const useCanvasStore = create<CanvasState>((set) => ({
  viewport: { scale: 1, position: { x: 0, y: 0 }, rotation: 0 },
  viewportSize: { width: 0, height: 0 },
  showGuides: true,
  selection: null,
  isPanning: false,
  documentSize: DOCUMENT_SIZE,
  initializeViewport: (viewportSize) =>
    set({
      viewportSize,
      viewport: getInitialViewport(viewportSize)
    }),
  setViewportSize: (viewportSize) => set({ viewportSize }),
  setScale: (scale, pivot) =>
    set((state) => ({
      viewport: zoomAtPoint(state.viewport, scale, getPivot(state, pivot))
    })),
  zoomBy: (factor, pivot) =>
    set((state) => ({
      viewport: zoomAtPoint(
        state.viewport,
        clampScale(state.viewport.scale * factor),
        getPivot(state, pivot)
      )
    })),
  setPosition: (position) =>
    set((state) => ({
      viewport: { ...state.viewport, position }
    })),
  panBy: (delta) =>
    set((state) => ({
      viewport: panBy(state.viewport, delta)
    })),
  setRotation: (rotation) =>
    set((state) => ({
      viewport: {
        ...state.viewport,
        rotation: clampRotation(rotation)
      }
    })),
  rotateBy: (delta) =>
    set((state) => ({
      viewport: {
        ...state.viewport,
        rotation: clampRotation(state.viewport.rotation + delta)
      }
    })),
  resetViewport: () =>
    set((state) => ({
      viewport: getInitialViewport(state.viewportSize),
      selection: null
    })),
  fitToScreen: () =>
    set((state) => ({
      viewport: getInitialViewport(state.viewportSize)
    })),
  toggleGuides: () => set((state) => ({ showGuides: !state.showGuides })),
  setSelection: (selection) => set({ selection }),
  setIsPanning: (isPanning) => set({ isPanning })
}));
