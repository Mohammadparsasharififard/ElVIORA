"use client";

import { useEffect, useRef } from "react";

import { loadImageElement } from "@/features/upload/validation";
import { processPortraitUpload } from "@/features/upload/process-portrait";
import { PORTRAIT_VIEWS } from "@/features/upload/types";
import { bootstrapReconstructionAdapter } from "@/features/hybrid-engine/adapters/reconstruction-adapter-factory";
import { mediaPipeLandmarkAdapter } from "@/features/hybrid-engine/adapters/MediaPipeLandmarkAdapter";
import {
  apiResponseToFaceMeshData,
  type ReconstructionApiResponse,
  type ReconstructionSource
} from "@/features/hybrid-engine/adapters/mesh-decode";
import { getEngineRegistry } from "@/lib/engine-registry";
import { agentDebugLog } from "@/lib/agent-debug-log";
import { useAnalysisStore } from "@/store/analysis-store";
import { useHybridStore } from "@/store/hybrid-store";
import { usePatientStore } from "@/store/patient-store";
import { useUploadStore } from "@/store/upload-store";

async function applyMeshResult(opts: {
  mesh: import("@/features/hybrid-engine/core/types").FaceMeshData;
  source: ReconstructionSource;
  vertexCount: number;
  warning: string | null;
  portraitWidth: number;
  portraitHeight: number;
  landmarks?: Array<{ x: number; y: number; z?: number }>;
  quality?: import("@/features/hybrid-engine/adapters/mesh-decode").ReconstructionQuality | null;
}) {
  const registry = getEngineRegistry();
  const {
    setReconstructedMesh,
    setReconstructionSource,
    setReconstructionVertexCount,
    setReconstructionWarning,
    setReconstructionProgress,
    setReconstructionStage,
    setReconstructionQuality,
    setMode,
    resetCamera
  } = useHybridStore.getState();

  registry.mesh.loadMesh(opts.mesh);
  setReconstructedMesh({ ...opts.mesh });
  usePatientStore.getState().setBaselineMesh(opts.mesh);
  setReconstructionSource(opts.source);
  setReconstructionVertexCount(opts.vertexCount);
  setReconstructionWarning(opts.warning);
  setReconstructionQuality(opts.quality ?? null);
  setReconstructionProgress(null);
  setReconstructionStage(null);
  setMode("3d");
  resetCamera();
  // #region agent log
  const tex = opts.mesh.texture as
    | { width?: number; height?: number }
    | undefined;
  agentDebugLog({
    hypothesisId: "A",
    location: "useFaceReconstruction.ts:applyMeshResult",
    message: "mesh written to hybrid store",
    data: {
      source: opts.source,
      vertexCount: opts.vertexCount,
      hasTexture: Boolean(opts.mesh.texture),
      textureW: tex?.width ?? 0,
      textureH: tex?.height ?? 0,
      hasNormalMap: Boolean(opts.mesh.normalMap),
      hasRoughnessMap: Boolean(opts.mesh.roughnessMap),
      hasHeroPhoto: Boolean(opts.mesh.heroPhoto),
      hasHeroCamera: Boolean(opts.mesh.heroCamera),
      atlasSize: opts.quality?.atlasSize ?? null,
      textureCoverage: opts.quality?.textureCoverage ?? null,
      landmarkErrorPx: opts.quality?.landmarkErrorPx ?? null,
      coverageDeg: opts.quality?.coverageDeg ?? null,
      viewCount: opts.quality?.viewCount ?? null,
      captureWarnings: opts.quality?.captureWarnings ?? [],
      warning: opts.warning,
      vertLen: opts.mesh.vertices?.length ?? 0,
      modeAfter: useHybridStore.getState().mode,
      meshInStore: Boolean(useHybridStore.getState().reconstructedMesh)
    },
    runId: "post-fix"
  });
  // #endregion

  if (opts.landmarks) {
    const safeLandmarks = opts.landmarks.map((l) => ({
      x: l.x,
      y: l.y,
      z: l.z ?? 0
    }));
    const sync = mediaPipeLandmarkAdapter.alignLandmarksToMesh(
      safeLandmarks,
      opts.mesh,
      opts.portraitWidth,
      opts.portraitHeight
    );
    registry.sceneManager.publishLandmarkSync(sync);
  }
}

function warningForResult(
  source: ReconstructionSource,
  captureWarnings: string[],
  extra?: string
): string | null {
  if (extra) {
    return extra;
  }
  if (captureWarnings.length > 0) {
    return captureWarnings.join(" ");
  }
  if (source === "flame_multiview" || source === "photogrammetry") {
    return null;
  }
  if (source === "flame_preview") {
    return "Fitted from a single frontal view, so the profile and the sides of the head are the model's best guess. Record a slow orbit video for a full fit.";
  }
  return "No face model — this is a placeholder. Check that the reconstruction service is running.";
}

type JobStatusPayload = {
  status: string;
  progress: number;
  stage: string;
  message: string;
  hasPreview?: boolean;
  hasResult?: boolean;
  preview?: ReconstructionApiResponse;
  result?: ReconstructionApiResponse;
  error?: string;
};

/** Survives Strict Mode remounts so one orbitKey never POSTs /video twice. */
const orbitJobByKey = new Map<string, Promise<string>>();

/**
 * Survives Strict Mode remounts so a finished job's multi-MB result is applied
 * exactly once, even if the React effect that started the download is cancelled.
 */
const orbitApplyByJobId = new Map<string, Promise<void>>();

async function extractFrameFromVideoBlob(
  blob: Blob,
  timeSeconds = 1.0
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    const url = URL.createObjectURL(blob);
    video.src = url;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.remove();
    };

    video.onloadedmetadata = () => {
      video.currentTime = Math.min(
        timeSeconds,
        Math.max(0.2, (video.duration || 2) * 0.5)
      );
    };

    video.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth || 720;
        canvas.height = video.videoHeight || 1280;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((b) => {
            cleanup();
            if (b) resolve(b);
            else reject(new Error("Failed to encode video frame."));
          }, "image/jpeg", 0.92);
        } else {
          cleanup();
          reject(new Error("Canvas context unavailable."));
        }
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    video.onerror = () => {
      cleanup();
      reject(new Error("Failed to load video element for frame extraction."));
    };
  });
}

async function startOrbitJob(
  orbitKey: string,
  blob: Blob,
  fileName: string,
  mode: "facial" | "full360" = "facial"
): Promise<string> {
  const existing = orbitJobByKey.get(orbitKey);
  if (existing) {
    return existing;
  }

  const started = (async () => {
    const formData = new FormData();
    formData.append("video", blob, fileName);
    formData.append("mode", mode);
    const startRes = await fetch("/api/reconstruct/video", {
      method: "POST",
      body: formData
    });
    if (!startRes.ok) {
      throw new Error(await startRes.text());
    }
    const { jobId } = (await startRes.json()) as { jobId: string };
    return jobId;
  })();

  orbitJobByKey.set(orbitKey, started);
  try {
    return await started;
  } catch (error) {
    orbitJobByKey.delete(orbitKey);
    throw error;
  }
}

async function fetchJobPayload(
  jobId: string,
  include?: "preview" | "result"
): Promise<JobStatusPayload> {
  const query = include ? `?include=${include}` : "";
  const res = await fetch(`/api/reconstruct/jobs/${jobId}${query}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(60_000)
  });
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return (await res.json()) as JobStatusPayload;
}

/**
 * Download + decode + store the finished mesh. Independent of React effect
 * cancellation so Strict Mode remounts cannot leave a blank viewport after a
 * successful server job.
 */
function applyCompletedOrbitJob(jobId: string): Promise<void> {
  const existing = orbitApplyByJobId.get(jobId);
  if (existing) {
    return existing;
  }

  const {
    setReconstructionStage,
    setReconstructionProgress,
    setReconstructionWarning
  } = useHybridStore.getState();

  // #region agent log
  agentDebugLog({
    hypothesisId: "A",
    location: "useFaceReconstruction.ts:applyCompletedOrbitJob",
    message: "start applyCompletedOrbitJob",
    data: { jobId }
  });
  // #endregion

  const applying = (async () => {
    setReconstructionStage("applying");
    setReconstructionProgress(0.99);
    setReconstructionWarning("Applying 3D face mesh…");

    const MAX_APPLY_ATTEMPTS = 3;
    let lastError: unknown = null;

    for (let attempt = 1; attempt <= MAX_APPLY_ATTEMPTS; attempt += 1) {
      try {
        const withResult = await fetchJobPayload(jobId, "result");
        // #region agent log
        agentDebugLog({
          hypothesisId: "A",
          location: "useFaceReconstruction.ts:applyCompletedOrbitJob",
          message: "result payload fetched",
          data: {
            jobId,
            attempt,
            hasResult: Boolean(withResult.result),
            status: withResult.status,
            source: withResult.result?.source,
            vertexCount: withResult.result?.vertexCount
          }
        });
        // #endregion
        if (!withResult.result) {
          throw new Error("Reconstruction completed without a mesh payload.");
        }
        const decoded = await apiResponseToFaceMeshData(withResult.result);
        // #region agent log
        agentDebugLog({
          hypothesisId: "D",
          location: "useFaceReconstruction.ts:applyCompletedOrbitJob",
          message: "decoded final reconstruction for photo fidelity",
          data: {
            jobId,
            attempt,
            source: decoded.source,
            vertexCount: decoded.vertexCount,
            fitError: withResult.result.fitError ?? null,
            atlasSize: decoded.quality.atlasSize ?? null,
            textureCoverage: decoded.quality.textureCoverage ?? null,
            landmarkErrorPx: decoded.quality.landmarkErrorPx ?? null,
            coverageDeg: decoded.quality.coverageDeg ?? null,
            viewCount: decoded.quality.viewCount ?? null,
            viewErrors: (decoded.quality.views ?? []).map((v) => ({
              label: v.label,
              yawDeg: v.yawDeg,
              errorPx: v.errorPx,
              coverage: v.coverage
            })),
            captureWarnings: decoded.quality.captureWarnings
          },
          runId: "post-fix"
        });
        // #endregion
        const portraitState = useUploadStore.getState().portrait;
        const faceByView = useAnalysisStore.getState().faceByView;
        await applyMeshResult({
          mesh: decoded.mesh,
          source: decoded.source,
          vertexCount: decoded.vertexCount,
          warning: warningForResult(
            decoded.source,
            decoded.quality.captureWarnings,
            withResult.result.fitError
              ? `Fit warning: ${withResult.result.fitError}`
              : undefined
          ),
          portraitWidth: portraitState?.width ?? 512,
          portraitHeight: portraitState?.height ?? 512,
          landmarks: faceByView.front?.landmarks,
          quality: decoded.quality
        });
        return;
      } catch (applyError) {
        lastError = applyError;
        // #region agent log
        agentDebugLog({
          hypothesisId: "A",
          location: "useFaceReconstruction.ts:applyCompletedOrbitJob",
          message: "apply attempt failed",
          data: {
            jobId,
            attempt,
            error:
              applyError instanceof Error
                ? applyError.message
                : String(applyError)
          }
        });
        // #endregion
        if (attempt < MAX_APPLY_ATTEMPTS) {
          setReconstructionWarning(
            `Downloading the finished mesh failed — retrying (${attempt}/${MAX_APPLY_ATTEMPTS})…`
          );
          await new Promise((resolve) => window.setTimeout(resolve, 2000));
        }
      }
    }

    throw new Error(
      `Downloading the finished mesh failed after ${MAX_APPLY_ATTEMPTS} attempts: ${
        lastError instanceof Error ? lastError.message : String(lastError)
      }`
    );
  })();

  orbitApplyByJobId.set(jobId, applying);
  void applying.catch(() => {
    // Allow a later poll / remount to retry a failed apply.
    orbitApplyByJobId.delete(jobId);
  });
  return applying;
}


export function useFaceReconstruction() {
  const captureSet = useUploadStore((state) => state.captureSet);
  const portrait = useUploadStore((state) => state.portrait);
  const orbitVideo = useUploadStore((state) => state.orbitVideo);
  // Landmarks are read via getState inside the effect so landmark updates do
  // not restart a multi-minute reconstruction job.
  const setReconstructedMesh = useHybridStore((s) => s.setReconstructedMesh);
  const setReconstructionSource = useHybridStore((s) => s.setReconstructionSource);
  const setReconstructionVertexCount = useHybridStore(
    (s) => s.setReconstructionVertexCount
  );
  const setReconstructionWarning = useHybridStore(
    (s) => s.setReconstructionWarning
  );
  const setReconstructionProgress = useHybridStore(
    (s) => s.setReconstructionProgress
  );
  const setReconstructionStage = useHybridStore((s) => s.setReconstructionStage);

  const frontLandmarks = useAnalysisStore(
    (state) => state.faceByView.front?.landmarks
  );
  const landmarksToken = frontLandmarks && frontLandmarks.length > 0 ? frontLandmarks.length : 0;

  const captureKey = PORTRAIT_VIEWS.map((view) => captureSet[view]?.url ?? "").join(
    "|"
  );
  const orbitCaptureMode = useUploadStore((state) => state.orbitCaptureMode);
  const orbitKey = orbitVideo
    ? `${orbitVideo.fileName}:${orbitVideo.createdAt}:${orbitCaptureMode}`
    : "";
  const jobPollRef = useRef<number | null>(null);
  const activeOrbitKeyRef = useRef<string | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const previewAppliedRef = useRef(false);
  const stillAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (jobPollRef.current !== null) {
        window.clearInterval(jobPollRef.current);
      }
      stillAbortRef.current?.abort();
    };
  }, []);

  // Orbit path — keyed only on orbitKey so capture/landmark churn cannot
  // cancel an in-flight job or POST /video again.
  useEffect(() => {
    if (!orbitVideo || !orbitKey) {
      if (!orbitKey && activeOrbitKeyRef.current) {
        orbitJobByKey.delete(activeOrbitKeyRef.current);
        activeOrbitKeyRef.current = null;
        activeJobIdRef.current = null;
      }
      return;
    }

    let cancelled = false;

    if (jobPollRef.current !== null) {
      window.clearInterval(jobPollRef.current);
      jobPollRef.current = null;
    }

    const attachPoll = (jobId: string) => {
      const failOrbit = async (message: string) => {
        if (jobPollRef.current !== null) {
          window.clearInterval(jobPollRef.current);
          jobPollRef.current = null;
        }
        console.warn(
          "[Orbit] Server job reported failure, falling back to biometric FLAME:",
          message
        );
        try {
          await fallbackOrbitToClientFit();
        } catch {
          setReconstructedMesh(null);
          setReconstructionSource(null);
          setReconstructionVertexCount(null);
          setReconstructionProgress(null);
          setReconstructionStage("failed");
          setReconstructionWarning(message);
        }
      };

      const poll = async () => {
        if (cancelled || activeJobIdRef.current !== jobId) return;

        const faceByView = useAnalysisStore.getState().faceByView;
        const job = await fetchJobPayload(jobId);
        if (cancelled || activeJobIdRef.current !== jobId) return;

        // Never mirror server 1.0 until a mesh is applied — otherwise the blue
        // bar vanishes while the viewport is still empty.
        const uiProgress =
          job.progress >= 1 &&
          (job.status === "completed" || job.status === "failed")
            ? 0.99
            : Math.min(job.progress, 0.99);
        setReconstructionProgress(uiProgress);
        setReconstructionStage(
          job.status === "completed" ? "applying" : job.stage
        );
        if (job.message) {
          setReconstructionWarning(job.message);
        }

        // Final result first so a broken preview can never block the mesh.
        if (job.status === "completed") {
          // #region agent log
          agentDebugLog({
            hypothesisId: "A",
            location: "useFaceReconstruction.ts:poll",
            message: "job status completed",
            data: {
              jobId,
              hasMesh: Boolean(useHybridStore.getState().reconstructedMesh),
              source: useHybridStore.getState().reconstructionSource,
              verts: useHybridStore.getState().reconstructionVertexCount,
              mode: useHybridStore.getState().mode,
              stage: job.stage,
              hasResult: Boolean(job.hasResult)
            }
          });
          // #endregion
          if (jobPollRef.current !== null) {
            window.clearInterval(jobPollRef.current);
            jobPollRef.current = null;
          }

          // Only skip when the *final* mesh is already applied. A flame_preview
          // in the store must never block fetching flame_multiview / photogrammetry.
          const existingSource = useHybridStore.getState().reconstructionSource;
          const hasFinalMesh =
            Boolean(useHybridStore.getState().reconstructedMesh) &&
            (existingSource === "flame_multiview" ||
              existingSource === "photogrammetry");
          if (hasFinalMesh) {
            // #region agent log
            agentDebugLog({
              hypothesisId: "A",
              location: "useFaceReconstruction.ts:poll",
              message: "skip apply — final mesh already in store",
              data: {
                jobId,
                source: existingSource,
                verts: useHybridStore.getState().reconstructionVertexCount
              }
            });
            // #endregion
            setReconstructionProgress(null);
            setReconstructionStage(null);
            return;
          }

          // Apply is module-scoped: React effect cancellation must not abort it.
          await applyCompletedOrbitJob(jobId);
          return;
        }

        if (job.status === "failed") {
          // #region agent log
          agentDebugLog({
            hypothesisId: "A",
            location: "useFaceReconstruction.ts:poll",
            message: "job status failed",
            data: { jobId, error: job.error ?? null, stage: job.stage }
          });
          // #endregion
          throw new Error(
            job.error ||
              "3D reconstruction failed. Check the capture (face visible, left→front→right) and that DECA is available."
          );
        }

        if (job.hasPreview && !previewAppliedRef.current) {
          try {
            const withPreview = await fetchJobPayload(jobId, "preview");
            if (
              cancelled ||
              activeJobIdRef.current !== jobId ||
              !withPreview.preview
            ) {
              return;
            }
            const decoded = await apiResponseToFaceMeshData(withPreview.preview);
            if (!cancelled && activeJobIdRef.current === jobId) {
              previewAppliedRef.current = true;
              const portraitState = useUploadStore.getState().portrait;
              await applyMeshResult({
                mesh: decoded.mesh,
                source: decoded.source,
                vertexCount: decoded.vertexCount,
                warning: "Quick preview — refining with all angles…",
                portraitWidth: portraitState?.width ?? 512,
                portraitHeight: portraitState?.height ?? 512,
                landmarks: faceByView.front?.landmarks,
                quality: decoded.quality
              });
              setReconstructionProgress(Math.min(withPreview.progress, 0.99));
              setReconstructionStage(withPreview.stage);
              setReconstructionWarning(
                withPreview.message || "Fitting the head to every angle…"
              );
            }
          } catch (previewError) {
            // Keep polling for the final result; preview is best-effort only.
            previewAppliedRef.current = true;
            setReconstructionWarning(
              previewError instanceof Error
                ? `Preview skipped: ${previewError.message}`
                : "Preview skipped — waiting for full fit…"
            );
          }
        }
      };

      void poll().catch((err) => {
        if (cancelled || activeJobIdRef.current !== jobId) return;
        failOrbit(
          err instanceof Error ? err.message : "HQ job polling failed"
        );
      });

      jobPollRef.current = window.setInterval(() => {
        void poll().catch((err) => {
          if (cancelled || activeJobIdRef.current !== jobId) return;
          failOrbit(
            err instanceof Error ? err.message : "HQ job polling failed"
          );
        });
      }, 2000);
    };

    const fallbackOrbitToClientFit = async () => {
      setReconstructionStage("fitting");
      setReconstructionProgress(0.35);
      setReconstructionWarning(
        "Fitting 3D cranial model from orbit capture (FLAME biometric fit)…"
      );

      const uploadState = useUploadStore.getState();
      let portraitState = uploadState.portrait;
      const captureSetState = uploadState.captureSet;
      const faceByViewState = useAnalysisStore.getState().faceByView;

      let frontImageSource: HTMLImageElement | null = null;
      if (portraitState?.url) {
        try {
          frontImageSource = await loadImageElement(portraitState.url);
        } catch {
          frontImageSource = null;
        }
      }

      if (!frontImageSource && orbitVideo) {
        try {
          const frameBlob = await extractFrameFromVideoBlob(orbitVideo.blob);
          portraitState = await processPortraitUpload(frameBlob, "orbit-front.jpg");
          useUploadStore.getState().setCaptureView("front", portraitState);
          frontImageSource = await loadImageElement(portraitState.url);
        } catch (e) {
          console.warn("[Orbit] Could not extract frame from video blob:", e);
        }
      }

      if (!frontImageSource) {
        throw new Error("No facial portrait frame available for reconstruction.");
      }

      const views: NonNullable<
        import("@/features/hybrid-engine/core/types").ReconstructionInput["views"]
      > = {};

      for (const view of PORTRAIT_VIEWS) {
        if (view === "front") continue;
        const item = captureSetState[view];
        if (!item?.url) continue;
        try {
          const image = await loadImageElement(item.url);
          views[view] = {
            image,
            width: item.width,
            height: item.height,
            landmarks: faceByViewState[view]?.landmarks
          };
        } catch {}
      }

      const input = {
        image: frontImageSource,
        width: portraitState?.width ?? frontImageSource.naturalWidth ?? 1024,
        height: portraitState?.height ?? frontImageSource.naturalHeight ?? 1024,
        landmarks: faceByViewState.front?.landmarks,
        views
      };

      const registry = getEngineRegistry();
      const { ProceduralFaceWrapper } = await import(
        "@/features/hybrid-engine/adapters/ProceduralFaceWrapper"
      );
      const adapter = new ProceduralFaceWrapper();
      registry.faceReconstruction.setAdapter(adapter);

      const result = await registry.faceReconstruction.reconstruct(input);
      if (cancelled || !result) return;

      const source = (result.source ?? "flame_multiview") as ReconstructionSource;
      const vertexCount = result.vertexCount ?? result.mesh.vertices.length / 3;

      registry.faceReconstruction.setLastResult(result);
      await applyMeshResult({
        mesh: result.mesh,
        source,
        vertexCount,
        warning: null,
        portraitWidth: input.width,
        portraitHeight: input.height,
        landmarks: faceByViewState.front?.landmarks,
        quality: null
      });

      setReconstructionProgress(null);
      setReconstructionStage(null);
      setReconstructionWarning(null);
    };

    const run = async () => {
      // Resume an existing job after Strict Mode remount / same-orbit re-entry.
      if (
        activeOrbitKeyRef.current === orbitKey &&
        activeJobIdRef.current
      ) {
        attachPoll(activeJobIdRef.current);
        return;
      }

      previewAppliedRef.current = false;
      activeOrbitKeyRef.current = orbitKey;

      setReconstructionStage("uploading");
      setReconstructionProgress(0.02);
      setReconstructionWarning("Processing orbit capture…");

      try {
        const jobId = await startOrbitJob(
          orbitKey,
          orbitVideo.blob,
          orbitVideo.fileName,
          orbitCaptureMode
        );
        if (cancelled) return;
        activeJobIdRef.current = jobId;
        attachPoll(jobId);
      } catch (orbitError) {
        console.warn(
          "[Orbit] Server video job unavailable, fitting via client FLAME engine:",
          orbitError
        );
        if (cancelled) return;
        await fallbackOrbitToClientFit();
      }
    };

    void run().catch((error) => {
      if (cancelled) return;
      setReconstructedMesh(null);
      setReconstructionSource(null);
      setReconstructionVertexCount(null);
      setReconstructionProgress(null);
      setReconstructionStage("failed");
      setReconstructionWarning(
        error instanceof Error ? error.message : "Reconstruction failed"
      );
    });

    return () => {
      cancelled = true;
      if (jobPollRef.current !== null) {
        window.clearInterval(jobPollRef.current);
        jobPollRef.current = null;
      }
      // Keep activeJobIdRef so a remount resumes the same server job.
    };
  }, [
    orbitKey,
    orbitVideo,
    orbitCaptureMode,
    setReconstructedMesh,
    setReconstructionProgress,
    setReconstructionSource,
    setReconstructionStage,
    setReconstructionVertexCount,
    setReconstructionWarning
  ]);

  // Still-image path — skipped when orbit video is active or multi-view model is loaded.
  useEffect(() => {
    if (orbitVideo || useHybridStore.getState().reconstructionSource === "flame_multiview") {
      return;
    }

    if (!portrait?.url) {
      setReconstructedMesh(null);
      setReconstructionSource(null);
      setReconstructionVertexCount(null);
      setReconstructionProgress(null);
      setReconstructionStage(null);
      if (activeOrbitKeyRef.current) {
        orbitJobByKey.delete(activeOrbitKeyRef.current);
      }
      activeOrbitKeyRef.current = null;
      activeJobIdRef.current = null;
      return;
    }

    let cancelled = false;
    stillAbortRef.current?.abort();
    const abort = new AbortController();
    stillAbortRef.current = abort;
    activeOrbitKeyRef.current = null;
    activeJobIdRef.current = null;

    const run = async () => {
      const registry = getEngineRegistry();
      const faceByView = useAnalysisStore.getState().faceByView;
      const adapter = bootstrapReconstructionAdapter();
      registry.faceReconstruction.setAdapter(adapter);

      const frontImage = await loadImageElement(portrait.url);
      if (cancelled || abort.signal.aborted) return;

      const views: NonNullable<
        import("@/features/hybrid-engine/core/types").ReconstructionInput["views"]
      > = {};

      for (const view of PORTRAIT_VIEWS) {
        if (view === "front") continue;
        const item = captureSet[view];
        if (!item?.url) continue;
        const image = await loadImageElement(item.url);
        views[view] = {
          image,
          width: item.width,
          height: item.height,
          landmarks: faceByView[view]?.landmarks
        };
      }

      const input = {
        image: frontImage,
        width: portrait.width,
        height: portrait.height,
        landmarks: frontLandmarks ?? faceByView.front?.landmarks,
        views
      };

      setReconstructionStage("fitting");
      setReconstructionProgress(0.05);
      setReconstructionWarning("Building 3D face model…");

      try {
        const result = await registry.faceReconstruction.reconstruct(input);
        if (cancelled || abort.signal.aborted || !result) return;

        const source = (result.source ?? "flame_multiview") as ReconstructionSource;
        const vertexCount =
          result.vertexCount ?? result.mesh.vertices.length / 3;

        registry.faceReconstruction.setLastResult(result);
        await applyMeshResult({
          mesh: result.mesh,
          source,
          vertexCount,
          warning: warningForResult(source, []),
          portraitWidth: portrait.width,
          portraitHeight: portrait.height,
          landmarks: faceByView.front?.landmarks,
          quality: null
        });
      } catch (error) {
        if (cancelled || abort.signal.aborted) return;
        setReconstructedMesh(null);
        setReconstructionSource(null);
        setReconstructionVertexCount(null);
        setReconstructionProgress(null);
        setReconstructionStage("failed");
        useHybridStore.getState().setReconstructionQuality(null);
        setReconstructionWarning(
          error instanceof Error
            ? error.message
            : "3D reconstruction failed. Keep RUN ElVIORA.cmd open and try again."
        );
      }
    };

    void run().catch((error) => {
      if (cancelled || abort.signal.aborted) return;
      setReconstructionWarning(
        error instanceof Error ? error.message : "Reconstruction failed"
      );
    });

    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [
    captureKey,
    orbitVideo,
    portrait,
    landmarksToken,
    captureSet,
    setReconstructedMesh,
    setReconstructionProgress,
    setReconstructionSource,
    setReconstructionStage,
    setReconstructionVertexCount,
    setReconstructionWarning
  ]);
}
