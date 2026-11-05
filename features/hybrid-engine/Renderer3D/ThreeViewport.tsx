"use client";

import { useEffect, useRef, useState } from "react";

import type { CameraPreset } from "@/store/hybrid-store";
import type { CameraProjection, FaceMeshData, ThreadLiftVector } from "../core/types";
import type { ThreeSceneManagerApi } from "./ThreeSceneManager";
import { agentDebugLog } from "@/lib/agent-debug-log";

interface ThreeViewportProps {
  mesh?: FaceMeshData | null;
  baseMesh?: FaceMeshData | null;
  landmarks?: Array<{ x: number; y: number; z?: number }> | null;
  threads?: ThreadLiftVector[] | null;
  regionHighlight?: Float32Array | null;
  wireframe?: boolean;
  projection?: CameraProjection;
  hdriEnabled?: boolean;
  show3DLandmarks?: boolean;
  showAnatomicalMuscles?: boolean;
  showThreadCurves?: boolean;
  showHeatmap?: boolean;
  cameraResetToken?: number;
  cameraPreset?: CameraPreset;
  cameraPresetToken?: number;
  onRegionSelect?: (regionId: string) => void;
  className?: string;
}

export function ThreeViewport({
  mesh = null,
  baseMesh = null,
  landmarks = null,
  threads = null,
  regionHighlight = null,
  wireframe = false,
  projection = "perspective",
  hdriEnabled = true,
  show3DLandmarks = false,
  showAnatomicalMuscles = false,
  showThreadCurves = true,
  showHeatmap = false,
  cameraResetToken = 0,
  cameraPreset = "default",
  cameraPresetToken = 0,
  onRegionSelect,
  className
}: ThreeViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ThreeSceneManagerApi | null>(null);
  const meshRef = useRef<FaceMeshData | null>(mesh);
  const fitSignatureRef = useRef<string | null>(null);
  const [sceneReady, setSceneReady] = useState(false);

  meshRef.current = mesh;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let cancelled = false;

    const init = async () => {
      try {
        const { createThreeSceneManager } = await import("./ThreeSceneManager");
        if (cancelled) {
          return;
        }

        const sceneManager = await createThreeSceneManager();
        sceneManager.mount(container);
        sceneRef.current = sceneManager;
        setSceneReady(true);
        try {
          const { useHybridStore } = await import("@/store/hybrid-store");
          useHybridStore.getState().setWebglOk(true);
        } catch {
          // ignore
        }

        const pendingMesh = meshRef.current;
        if (pendingMesh) {
          sceneManager.setMesh(pendingMesh);
        } else {
          sceneManager.setPlaceholderMesh();
        }

        sceneManager.setWireframe(wireframe);
        sceneManager.setProjection(projection);
        sceneManager.setHdriEnabled(hdriEnabled);

        const bounds = container.getBoundingClientRect();
        if (bounds.width > 0 && bounds.height > 0) {
          sceneManager.resize(bounds.width, bounds.height);
        }

        // Successful load clears the one-shot reload guard.
        try {
          sessionStorage.removeItem("elviora-chunk-reload");
        } catch {
          // ignore
        }
      } catch (error) {
        if (cancelled) {
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        const isChunkError =
          (error instanceof Error && error.name === "ChunkLoadError") ||
          /Loading chunk|ChunkLoadError/i.test(message);
        if (isChunkError) {
          try {
            if (!sessionStorage.getItem("elviora-chunk-reload")) {
              sessionStorage.setItem("elviora-chunk-reload", "1");
              window.location.reload();
              return;
            }
          } catch {
            // ignore storage failures
          }
        }
        console.error("[ThreeViewport] failed to init 3D scene", error);
        try {
          const { useHybridStore } = await import("@/store/hybrid-store");
          const store = useHybridStore.getState();
          store.setWebglOk(false);
          store.setReconstructionWarning(
            `3D viewport failed to start: ${message}. Try refreshing the page or updating your GPU drivers.`
          );
        } catch {
          // store may be unavailable during teardown
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
      setSceneReady(false);
      void import("@/store/hybrid-store").then(({ useHybridStore }) => {
        useHybridStore.getState().setWebglOk(null);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- init once per mount
  }, []);

  useEffect(() => {
    if (!sceneReady || !sceneRef.current) {
      // #region agent log
      agentDebugLog({
        hypothesisId: "B",
        location: "ThreeViewport.tsx:meshEffect",
        message: "mesh effect skipped — scene not ready",
        data: {
          sceneReady,
          hasMesh: Boolean(mesh),
          vertLen: mesh?.vertices?.length ?? 0
        }
      });
      // #endregion
      return;
    }

    if (mesh) {
      // #region agent log
      agentDebugLog({
        hypothesisId: "B",
        location: "ThreeViewport.tsx:meshEffect",
        message: "calling updateMesh",
        data: {
          vertLen: mesh.vertices.length,
          hasTexture: Boolean(mesh.texture),
          uvLen: mesh.uvs?.length ?? 0,
          idxLen: mesh.indices?.length ?? 0
        }
      });
      // #endregion
      sceneRef.current.updateMesh(mesh);
      // Always refit after a full topology/texture change (preview → final).
      const fitSignature = [
        mesh.vertices.length,
        mesh.indices.length,
        mesh.texture ? `t${(mesh.texture as HTMLCanvasElement).width ?? 0}` : "-",
        mesh.sourceIndex ? "s" : "-",
        mesh.normalMap ? "n" : "-",
        mesh.mmPerUnit ?? 0
      ].join(":");
      if (fitSignatureRef.current !== fitSignature) {
        fitSignatureRef.current = fitSignature;
        requestAnimationFrame(() => {
          sceneRef.current?.resetCamera();
        });
      }
    } else {
      fitSignatureRef.current = null;
      // #region agent log
      agentDebugLog({
        hypothesisId: "B",
        location: "ThreeViewport.tsx:meshEffect",
        message: "setting placeholder — mesh prop null",
        data: { sceneReady }
      });
      // #endregion
      sceneRef.current.setPlaceholderMesh();
    }
  }, [mesh, sceneReady]);

  useEffect(() => {
    if (!sceneReady || !sceneRef.current) {
      return;
    }
    sceneRef.current.setRegionHighlight(regionHighlight);
  }, [regionHighlight, mesh, sceneReady]);

  useEffect(() => {
    if (!sceneReady) {
      return;
    }

    sceneRef.current?.setWireframe(wireframe);
  }, [wireframe, sceneReady]);

  useEffect(() => {
    if (!sceneReady) {
      return;
    }

    sceneRef.current?.setProjection(projection);
  }, [projection, sceneReady]);

  useEffect(() => {
    if (!sceneReady) {
      return;
    }

    sceneRef.current?.setHdriEnabled(hdriEnabled);
  }, [hdriEnabled, sceneReady]);

  useEffect(() => {
    if (!sceneReady) {
      return;
    }

    sceneRef.current?.resetCamera();
  }, [cameraResetToken, sceneReady]);

  useEffect(() => {
    if (!sceneReady) {
      return;
    }

    sceneRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset, cameraPresetToken, sceneReady]);

  useEffect(() => {
    if (!sceneReady || !sceneRef.current) {
      return;
    }
    sceneRef.current.setLandmarks(landmarks, Boolean(show3DLandmarks));
  }, [landmarks, show3DLandmarks, sceneReady]);

  useEffect(() => {
    if (!sceneReady || !sceneRef.current) {
      return;
    }
    sceneRef.current.setThreads(threads, Boolean(showThreadCurves));
  }, [threads, showThreadCurves, sceneReady]);

  useEffect(() => {
    if (!sceneReady || !sceneRef.current) {
      return;
    }
    sceneRef.current.setShowMuscles(Boolean(showAnatomicalMuscles));
  }, [showAnatomicalMuscles, sceneReady, mesh]);

  useEffect(() => {
    if (!sceneReady || !sceneRef.current) {
      return;
    }
    sceneRef.current.setHeatmap(Boolean(showHeatmap), baseMesh);
  }, [showHeatmap, baseMesh, mesh, sceneReady]);

  useEffect(() => {
    if (!sceneReady || !sceneRef.current) {
      return;
    }
    sceneRef.current.setOnRegionSelect(onRegionSelect ?? null);
  }, [onRegionSelect, sceneReady]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }

      sceneRef.current?.resize(
        entry.contentRect.width,
        entry.contentRect.height
      );
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className={className ?? "h-full w-full bg-canvas"}
      aria-label="3D planning viewport"
    />
  );
}
