"use client";

import { useCallback, useEffect, useRef } from "react";
import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";

import {
  getMouseWheelZoomFactor,
  getPinchZoomFactor,
  getWheelPanDelta,
  isPinchZoomWheel,
  isTrackpadPixelScroll,
  normalizeSelectionRect,
  ZOOM_STEP
} from "./canvas-utils";
import type { Point } from "./types";
import { useCanvasStore } from "@/store/canvas-store";
import { useWorkspaceStore } from "@/store/workspace-store";

interface InteractionState {
  mode: "idle" | "pan" | "select" | "rotate";
  startPoint: Point;
  lastPoint: Point;
  spacePressed: boolean;
}

const initialInteractionState: InteractionState = {
  mode: "idle",
  startPoint: { x: 0, y: 0 },
  lastPoint: { x: 0, y: 0 },
  spacePressed: false
};

function getWheelPivot(
  stage: Konva.Stage,
  nativeEvent: WheelEvent
): Point | null {
  const pointer = stage.getPointerPosition();
  if (pointer) {
    return pointer;
  }

  const container = stage.container();
  if (!container) {
    return null;
  }

  const rect = container.getBoundingClientRect();
  return {
    x: nativeEvent.clientX - rect.left,
    y: nativeEvent.clientY - rect.top
  };
}

export function useCanvasInteraction(
  stageRef: React.RefObject<Konva.Stage | null>,
  stageReady: boolean
) {
  const activeTool = useWorkspaceStore((state) => state.activeTool);
  const interactionRef = useRef<InteractionState>(initialInteractionState);

  const zoomBy = useCanvasStore((state) => state.zoomBy);
  const panBy = useCanvasStore((state) => state.panBy);
  const rotateBy = useCanvasStore((state) => state.rotateBy);
  const setSelection = useCanvasStore((state) => state.setSelection);
  const setIsPanning = useCanvasStore((state) => state.setIsPanning);

  const getPointer = useCallback((): Point | null => {
    const stage = stageRef.current;
    if (!stage) {
      return null;
    }

    const pointer = stage.getPointerPosition();
    if (!pointer) {
      return null;
    }

    return { x: pointer.x, y: pointer.y };
  }, [stageRef]);

  const shouldPan = useCallback(() => {
    const { spacePressed } = interactionRef.current;
    return spacePressed || activeTool === "pan" || activeTool === "hand";
  }, [activeTool]);

  const handleWheel = useCallback(
    (event: KonvaEventObject<WheelEvent>) => {
      event.evt.preventDefault();
      event.evt.stopPropagation();

      const stage = stageRef.current;
      if (!stage) {
        return;
      }

      const nativeEvent = event.evt;

      if (isPinchZoomWheel(nativeEvent)) {
        const pivot = getWheelPivot(stage, nativeEvent);
        if (!pivot) {
          return;
        }

        const factor = getPinchZoomFactor(nativeEvent.deltaY);
        if (Math.abs(factor - 1) > 0.0001) {
          zoomBy(factor, pivot);
        }
        return;
      }

      if (isTrackpadPixelScroll(nativeEvent)) {
        const panDelta = getWheelPanDelta(nativeEvent);
        if (Math.abs(panDelta.x) > 0.01 || Math.abs(panDelta.y) > 0.01) {
          panBy(panDelta);
        }
        return;
      }

      const pivot = getWheelPivot(stage, nativeEvent);
      if (!pivot) {
        return;
      }

      const factor = getMouseWheelZoomFactor(nativeEvent.deltaY);
      zoomBy(factor, pivot);
    },
    [panBy, stageRef, zoomBy]
  );

  const handleMouseDown = useCallback(() => {
    const pointer = getPointer();
    if (!pointer) {
      return;
    }

    if (shouldPan()) {
      interactionRef.current = {
        mode: "pan",
        startPoint: pointer,
        lastPoint: pointer,
        spacePressed: interactionRef.current.spacePressed
      };
      setIsPanning(true);
      return;
    }

    if (activeTool === "select") {
      interactionRef.current = {
        mode: "select",
        startPoint: pointer,
        lastPoint: pointer,
        spacePressed: false
      };
      setSelection({
        x: pointer.x,
        y: pointer.y,
        width: 0,
        height: 0
      });
      return;
    }

    if (activeTool === "zoom") {
      zoomBy(ZOOM_STEP, pointer);
      return;
    }

    if (activeTool === "measure") {
      interactionRef.current = {
        mode: "rotate",
        startPoint: pointer,
        lastPoint: pointer,
        spacePressed: false
      };
    }
  }, [activeTool, getPointer, setIsPanning, setSelection, shouldPan, zoomBy]);

  const handleMouseMove = useCallback(() => {
    const pointer = getPointer();
    if (!pointer) {
      return;
    }

    const interaction = interactionRef.current;

    if (interaction.mode === "pan") {
      const delta = {
        x: pointer.x - interaction.lastPoint.x,
        y: pointer.y - interaction.lastPoint.y
      };
      panBy(delta);
      interactionRef.current.lastPoint = pointer;
      return;
    }

    if (interaction.mode === "select") {
      setSelection(
        normalizeSelectionRect(interaction.startPoint, pointer) ?? {
          x: pointer.x,
          y: pointer.y,
          width: 0,
          height: 0
        }
      );
      return;
    }

    if (interaction.mode === "rotate") {
      const deltaX = pointer.x - interaction.lastPoint.x;
      rotateBy(deltaX * 0.35);
      interactionRef.current.lastPoint = pointer;
    }
  }, [getPointer, panBy, rotateBy, setSelection]);

  const endInteraction = useCallback(() => {
    if (interactionRef.current.mode === "select") {
      const currentSelection = useCanvasStore.getState().selection;
      if (
        currentSelection &&
        (currentSelection.width < 4 || currentSelection.height < 4)
      ) {
        setSelection(null);
      }
    }

    interactionRef.current = {
      ...interactionRef.current,
      mode: "idle"
    };
    setIsPanning(false);
  }, [setIsPanning, setSelection]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !stageReady) {
      return;
    }

    stage.on("wheel", handleWheel);
    stage.on("mousedown", handleMouseDown);
    stage.on("mousemove", handleMouseMove);
    stage.on("mouseup", endInteraction);
    stage.on("mouseleave", endInteraction);

    return () => {
      stage.off("wheel", handleWheel);
      stage.off("mousedown", handleMouseDown);
      stage.off("mousemove", handleMouseMove);
      stage.off("mouseup", endInteraction);
      stage.off("mouseleave", endInteraction);
    };
  }, [
    endInteraction,
    handleMouseDown,
    handleMouseMove,
    handleWheel,
    stageReady,
    stageRef
  ]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space" && !event.repeat) {
        event.preventDefault();
        interactionRef.current.spacePressed = true;
      }

      if (event.key === "0" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        useCanvasStore.getState().resetViewport();
      }

      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        useCanvasStore.getState().zoomBy(ZOOM_STEP);
      }

      if (event.key === "-") {
        event.preventDefault();
        useCanvasStore.getState().zoomBy(1 / ZOOM_STEP);
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        interactionRef.current.spacePressed = false;
        if (interactionRef.current.mode === "pan") {
          endInteraction();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [endInteraction]);

  return {
    cursor:
      shouldPan() || interactionRef.current.mode === "pan"
        ? "grab"
        : activeTool === "select"
          ? "crosshair"
          : activeTool === "zoom"
            ? "zoom-in"
            : activeTool === "measure"
              ? "alias"
              : "default"
  };
}
