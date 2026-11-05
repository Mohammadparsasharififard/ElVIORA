"use client";

import { useEffect, useRef, useState } from "react";
import type Konva from "konva";

import { loadImageElement } from "@/features/upload/validation";
import { useAnalysisStore } from "@/store/analysis-store";
import { useCanvasStore } from "@/store/canvas-store";
import { useFillerPreview } from "@/features/procedures/fillers/useFillerPreview";
import { useFillersStore } from "@/store/fillers-store";
import { useUploadStore } from "@/store/upload-store";

import { useCanvasInteraction } from "./useCanvasInteraction";

type KonvaDrawModule = typeof import("./konva-draw");

export function EditorStage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const gridLayerRef = useRef<Konva.Layer | null>(null);
  const contentLayerRef = useRef<Konva.Layer | null>(null);
  const selectionLayerRef = useRef<Konva.Layer | null>(null);
  const portraitImageRef = useRef<HTMLImageElement | null>(null);
  const drawModuleRef = useRef<KonvaDrawModule | null>(null);
  const [portraitImage, setPortraitImage] = useState<HTMLImageElement | null>(
    null
  );
  const [isReady, setIsReady] = useState(false);
  const [stageReady, setStageReady] = useState(false);
  const [portraitVersion, setPortraitVersion] = useState(0);

  const viewport = useCanvasStore((state) => state.viewport);
  const viewportSize = useCanvasStore((state) => state.viewportSize);
  const documentSize = useCanvasStore((state) => state.documentSize);
  const showGuides = useCanvasStore((state) => state.showGuides);
  const selection = useCanvasStore((state) => state.selection);
  const isPanning = useCanvasStore((state) => state.isPanning);
  const initializeViewport = useCanvasStore((state) => state.initializeViewport);
  const setViewportSize = useCanvasStore((state) => state.setViewportSize);
  const portrait = useUploadStore((state) => state.portrait);
  const captureSet = useUploadStore((state) => state.captureSet);
  const analysisView = useAnalysisStore((state) => state.analysisView);
  const face = useAnalysisStore((state) => state.face);
  const faceByView = useAnalysisStore((state) => state.faceByView);
  const showMesh = useAnalysisStore((state) => state.showMesh);
  const showLandmarks = useAnalysisStore((state) => state.showLandmarks);
  const showBoundingBox = useAnalysisStore((state) => state.showBoundingBox);
  const showMeasurements = useAnalysisStore((state) => state.showMeasurements);
  const showFrontalDiagram = useAnalysisStore((state) => state.showFrontalDiagram);
  const showProfileDiagram = useAnalysisStore((state) => state.showProfileDiagram);
  const fillers = useFillersStore((state) => state.fillers);
  const [frontalDiagramImage, setFrontalDiagramImage] =
    useState<HTMLImageElement | null>(null);
  const [profileDiagramImage, setProfileDiagramImage] =
    useState<HTMLImageElement | null>(null);

  const activePortrait =
    captureSet[analysisView] ?? (analysisView === "front" ? portrait : null);
  const activeFace = faceByView[analysisView] ?? face;

  const { previewCanvas, previewKey } = useFillerPreview(
    portraitImage,
    analysisView === "front" ? activeFace?.landmarks ?? null : null,
    fillers
  );

  const displayImage = previewCanvas ?? portraitImage;

  useEffect(() => {
    let cancelled = false;
    if (showFrontalDiagram && !frontalDiagramImage) {
      void loadImageElement("/analysis/harmony/frontal-diagram.png").then(
        (image) => {
          if (!cancelled) {
            setFrontalDiagramImage(image);
          }
        }
      );
    }
    if (showProfileDiagram && !profileDiagramImage) {
      void loadImageElement("/analysis/harmony/profile-diagram.png").then(
        (image) => {
          if (!cancelled) {
            setProfileDiagramImage(image);
          }
        }
      );
    }
    return () => {
      cancelled = true;
    };
  }, [
    frontalDiagramImage,
    profileDiagramImage,
    showFrontalDiagram,
    showProfileDiagram
  ]);

  const { cursor } = useCanvasInteraction(stageRef, stageReady);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const updateSize = () => {
      const { width, height } = container.getBoundingClientRect();
      if (width === 0 || height === 0) {
        return;
      }

      setViewportSize({ width, height });

      if (!isReady) {
        initializeViewport({ width, height });
        setIsReady(true);
      }
    };

    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(container);

    return () => observer.disconnect();
  }, [initializeViewport, isReady, setViewportSize]);

  useEffect(() => {
    if (!activePortrait?.url) {
      portraitImageRef.current = null;
      setPortraitImage(null);
      setPortraitVersion((value) => value + 1);
      return;
    }

    let cancelled = false;

    loadImageElement(activePortrait.url)
      .then((image) => {
        if (!cancelled) {
          portraitImageRef.current = image;
          setPortraitImage(image);
          setPortraitVersion((value) => value + 1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          portraitImageRef.current = null;
          setPortraitImage(null);
          setPortraitVersion((value) => value + 1);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activePortrait?.url]);

  const canRender = isReady && viewportSize.width > 0 && viewportSize.height > 0;

  useEffect(() => {
    if (!canRender || !containerRef.current) {
      return;
    }

    let cancelled = false;
    const konvaContainer = document.createElement("div");
    konvaContainer.className = "h-full w-full";
    containerRef.current.appendChild(konvaContainer);

    const initStage = async () => {
      const [KonvaModule, drawModule] = await Promise.all([
        import("konva"),
        import("./konva-draw")
      ]);

      if (cancelled || !containerRef.current) {
        return;
      }

      const Konva = KonvaModule.default;
      drawModuleRef.current = drawModule;

      const stage = new Konva.Stage({
        container: konvaContainer,
        width: viewportSize.width,
        height: viewportSize.height
      });

      const gridLayer = new Konva.Layer({ listening: false });
      const contentLayer = new Konva.Layer();
      const selectionLayer = new Konva.Layer({ listening: false });

      stage.add(gridLayer);
      stage.add(contentLayer);
      stage.add(selectionLayer);

      stageRef.current = stage;
      gridLayerRef.current = gridLayer;
      contentLayerRef.current = contentLayer;
      selectionLayerRef.current = selectionLayer;
      setStageReady(true);
    };

    void initStage();

    return () => {
      cancelled = true;
      setStageReady(false);
      stageRef.current?.destroy();
      konvaContainer.remove();
      stageRef.current = null;
      gridLayerRef.current = null;
      contentLayerRef.current = null;
      selectionLayerRef.current = null;
      drawModuleRef.current = null;
    };
  }, [canRender, viewportSize.height, viewportSize.width]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }

    stage.width(viewportSize.width);
    stage.height(viewportSize.height);
  }, [viewportSize.height, viewportSize.width]);

  useEffect(() => {
    const gridLayer = gridLayerRef.current;
    const contentLayer = contentLayerRef.current;
    const selectionLayer = selectionLayerRef.current;
    const drawModule = drawModuleRef.current;

    if (!gridLayer || !contentLayer || !selectionLayer || !drawModule) {
      return;
    }

    drawModule.drawInfiniteGrid(
      gridLayer,
      viewportSize,
      viewport.position,
      viewport.scale
    );
    drawModule.updateContentLayerTransform(contentLayer, viewport, documentSize);
    drawModule.drawDocumentContent(
      contentLayer,
      documentSize,
      activePortrait,
      displayImage,
      showGuides,
      {
        face: activeFace,
        analysisView,
        showMesh,
        showLandmarks,
        showBoundingBox,
        showMeasurements,
        showFrontalDiagram,
        showProfileDiagram,
        frontalDiagramImage,
        profileDiagramImage
      }
    );
    drawModule.drawSelection(selectionLayer, selection);
  }, [
    activeFace,
    activePortrait,
    analysisView,
    documentSize,
    displayImage,
    fillers,
    frontalDiagramImage,
    portraitVersion,
    previewCanvas,
    previewKey,
    profileDiagramImage,
    selection,
    showBoundingBox,
    showFrontalDiagram,
    showMeasurements,
    showGuides,
    showLandmarks,
    showMesh,
    showProfileDiagram,
    viewport,
    viewportSize
  ]);

  return (
    <div
      ref={containerRef}
      className="relative min-h-0 flex-1 touch-none overflow-hidden bg-canvas"
      style={{ cursor: isPanning ? "grabbing" : cursor }}
    >
      {!canRender && (
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
          Initializing canvas...
        </div>
      )}
    </div>
  );
}
