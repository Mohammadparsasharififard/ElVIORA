"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { AlertTriangle, Camera, Loader2, Upload, Video, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { estimateYawFromMatrix, isYawInTarget, nearestYawBucket } from "@/features/analysis/head-pose";
import { CameraDeviceSelect } from "@/features/upload/CameraDeviceSelect";
import { openCameraStream, isFrontFacingDevice } from "@/features/upload/camera-devices";
import {
  OrbitHeadSchematic,
  type OrbitCoverage
} from "@/features/upload/OrbitHeadSchematic";
import { useCameraDeviceSelection } from "@/features/upload/useCameraDeviceSelection";
import { cn } from "@/lib/cn";
import { useUploadStore } from "@/store/upload-store";

/** Soft auto-stop so a full left→front→right turn (to ears) can finish. */
const MAX_RECORD_SECONDS_FACIAL = 28;
const MAX_RECORD_SECONDS_FULL360 = 45;
const MIN_BLOB_BYTES = 10_000;
/** Live yaw sample interval — paint schematic only; never stops recording. */
const COVERAGE_SAMPLE_MS = 350;
const YAW_SIDE_THRESHOLD = 18;
const YAW_EAR_THRESHOLD = 55;
const EMPTY_COVERAGE: OrbitCoverage = {
  left: false,
  front: false,
  right: false,
  leftEar: false,
  rightEar: false
};

function captureVideoStill(video: HTMLVideoElement): Promise<Blob | null> {
  if (video.videoWidth <= 0 || video.videoHeight <= 0) {
    return Promise.resolve(null);
  }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return Promise.resolve(null);
  }
  ctx.drawImage(video, 0, 0);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.92);
  });
}

type GuidePhase = "idle" | "left" | "front" | "right" | "finishing" | "done";

function guideForElapsed(elapsed: number): { phase: GuidePhase; hint: string } {
  if (elapsed < 6) {
    return {
      phase: "left",
      hint: "Turn LEFT until your left ear and temple are clear"
    };
  }
  if (elapsed < 12) {
    return {
      phase: "front",
      hint: "Face the camera, then continue turning right"
    };
  }
  if (elapsed < 24) {
    return {
      phase: "right",
      hint: "Turn RIGHT until your right ear and temple are clear"
    };
  }
  return {
    phase: "finishing",
    hint: "Almost done — hold still or press Stop"
  };
}

function OrbitCaptureWarnings({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-left",
        className
      )}
    >
      <p className="flex items-start gap-1.5 text-[11px] font-medium text-amber-100">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Capture warnings — weak video will not build a good 3D face
      </p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[11px] leading-relaxed text-amber-100/90">
        <li>
          Record the <span className="font-medium text-amber-50">whole</span>{" "}
          turn in one take. Angles are detected from the finished video — not
          live during recording.
        </li>
        <li>
          Use sharp, bright video: face fills most of the frame, even lighting,
          no motion blur.
        </li>
        <li>
          Cover{" "}
          <span className="font-medium text-amber-50">
            left → front → right
          </span>{" "}
          (about ±20° or more each side). Keep the chin level — do not nod
          up/down.
        </li>
      </ul>
    </div>
  );
}

export function OrbitVideoCapture({
  className,
  compact = false,
  hero = false
}: {
  className?: string;
  /** Shorter card for the import overlay — keeps Record orbit on-screen. */
  compact?: boolean;
  /** Full-width primary Record button for the centered import CTA. */
  hero?: boolean;
}) {
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  /** Best near-frontal still for 2D analysis (chosen by |yaw|, not a timer). */
  const frontStillRef = useRef<Blob | null>(null);
  const frontBestAbsYawRef = useRef<number>(Infinity);
  /** Best L/R profile stills for 2D ABC (same orbit video as frontal). */
  const leftStillRef = useRef<Blob | null>(null);
  const rightStillRef = useRef<Blob | null>(null);
  const leftBestScoreRef = useRef<number>(-Infinity);
  const rightBestScoreRef = useRef<number>(-Infinity);

  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [guidePhase, setGuidePhase] = useState<GuidePhase>("idle");
  const [guideHint, setGuideHint] = useState(
    "Press Start, then slowly turn left → front → right (chin level)"
  );
  const [coverage, setCoverage] = useState<OrbitCoverage>(EMPTY_COVERAGE);
  const [liveYaw, setLiveYaw] = useState<number | null>(null);
  const coverageBusyRef = useRef(false);
  const yawBucketsRef = useRef<number[]>([]);
  const coverageSnapshotRef = useRef<OrbitCoverage>(EMPTY_COVERAGE);

  const setOrbitVideo = useUploadStore((state) => state.setOrbitVideo);
  const setOrbitCaptureQuality = useUploadStore(
    (state) => state.setOrbitCaptureQuality
  );
  const orbitCaptureMode = useUploadStore((state) => state.orbitCaptureMode);
  const setOrbitCaptureMode = useUploadStore((state) => state.setOrbitCaptureMode);
  const uploadBlob = useUploadStore((state) => state.uploadBlob);
  const orbitVideo = useUploadStore((state) => state.orbitVideo);
  const {
    devices,
    deviceId,
    setDeviceId,
    devicesError,
    ready: devicesReady
  } = useCameraDeviceSelection(open);
  const mirrorPreview = isFrontFacingDevice(devices, deviceId);
  const maxRecordSeconds =
    orbitCaptureMode === "full360"
      ? MAX_RECORD_SECONDS_FULL360
      : MAX_RECORD_SECONDS_FACIAL;

  const stopCamera = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore double-stop
      }
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setIsReady(false);
    setRecording(false);
  }, []);

  const close = () => {
    stopCamera();
    setOpen(false);
    setError(null);
    setElapsed(0);
    setGuidePhase("idle");
    setGuideHint(
      "Press Start, then slowly turn left → front → right (chin level)"
    );
    setCoverage(EMPTY_COVERAGE);
    setLiveYaw(null);
    yawBucketsRef.current = [];
    coverageSnapshotRef.current = EMPTY_COVERAGE;
    frontStillRef.current = null;
    frontBestAbsYawRef.current = Infinity;
  };

  useEffect(() => {
    if (!open || !devicesReady) {
      return;
    }
    let cancelled = false;
    setIsReady(false);
    setError(null);

    const start = async () => {
      try {
        const stream = await openCameraStream({
          deviceId,
          width: 1280,
          height: 720
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setIsReady(true);
        }
      } catch {
        setError(
          devicesError ||
            "Camera permission denied or unavailable. If using Phone Link, enable Connected camera and pick it below."
        );
      }
    };
    void start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setIsReady(false);
    };
  }, [open, devicesReady, deviceId, devicesError]);

  // Timer + timed guidance (soft auto-stop only — never from coverage).
  useEffect(() => {
    if (!open || !recording) {
      return;
    }

    const startedAt = Date.now();
    const id = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt) / 1000);
      setElapsed(seconds);
      const guide = guideForElapsed(seconds);
      setGuidePhase(guide.phase);
      setGuideHint(guide.hint);

      if (seconds >= maxRecordSeconds) {
        if (
          recorderRef.current &&
          recorderRef.current.state !== "inactive"
        ) {
          recorderRef.current.stop();
        }
      }
    }, 250);

    return () => window.clearInterval(id);
  }, [open, recording, maxRecordSeconds]);

  // Live yaw → schematic paint + keep the most frontal still for 2D analysis.
  useEffect(() => {
    if (!open || !recording) {
      return;
    }

    let cancelled = false;

    const sampleCoverage = async () => {
      if (cancelled || coverageBusyRef.current) {
        return;
      }
      const video = videoRef.current;
      if (!video || video.videoWidth <= 0) {
        return;
      }

      coverageBusyRef.current = true;
      try {
        const { detectFaceLandmarks } = await import(
          "@/features/analysis/detect-face"
        );
        const maxW = 320;
        const scale = Math.min(1, maxW / video.videoWidth);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const result = await detectFaceLandmarks(canvas);
        if (cancelled || !result.transformationMatrix) {
          return;
        }
        const yaw = estimateYawFromMatrix(result.transformationMatrix);
        setLiveYaw(yaw);
        setCoverage((prev) => {
          const next: OrbitCoverage = {
            left: prev.left || yaw > YAW_SIDE_THRESHOLD,
            front: prev.front || Math.abs(yaw) <= YAW_SIDE_THRESHOLD,
            right: prev.right || yaw < -YAW_SIDE_THRESHOLD,
            leftEar: prev.leftEar || yaw >= YAW_EAR_THRESHOLD,
            rightEar: prev.rightEar || yaw <= -YAW_EAR_THRESHOLD
          };
          const bucket = nearestYawBucket(yaw);
          const buckets = new Set(yawBucketsRef.current);
          buckets.add(bucket);
          yawBucketsRef.current = Array.from(buckets).sort((a, b) => a - b);
          coverageSnapshotRef.current = next;
          return next;
        });

        // 2D consultation uses captureSet front + profiles from the same orbit.
        const absYaw = Math.abs(yaw);
        if (
          isYawInTarget(yaw, "front") &&
          absYaw < frontBestAbsYawRef.current &&
          videoRef.current
        ) {
          const still = await captureVideoStill(videoRef.current);
          if (!cancelled && still) {
            frontStillRef.current = still;
            frontBestAbsYawRef.current = absYaw;
          }
        }
        // Prefer ~±55–65° for clear ear/temple (center of profile band).
        if (isYawInTarget(yaw, "left_profile") && videoRef.current) {
          const score = 1 - Math.abs(yaw - 58) / 40;
          if (score > leftBestScoreRef.current) {
            const still = await captureVideoStill(videoRef.current);
            if (!cancelled && still) {
              leftStillRef.current = still;
              leftBestScoreRef.current = score;
            }
          }
        }
        if (isYawInTarget(yaw, "right_profile") && videoRef.current) {
          const score = 1 - Math.abs(yaw + 58) / 40;
          if (score > rightBestScoreRef.current) {
            const still = await captureVideoStill(videoRef.current);
            if (!cancelled && still) {
              rightStillRef.current = still;
              rightBestScoreRef.current = score;
            }
          }
        }
      } catch {
        // Missed frame — leave coverage as-is; never abort recording.
      } finally {
        coverageBusyRef.current = false;
      }
    };

    const id = window.setInterval(() => {
      void sampleCoverage();
    }, COVERAGE_SAMPLE_MS);
    void sampleCoverage();

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [open, recording]);

  const finishRecording = useCallback(
    async (blob: Blob) => {
      if (blob.size < MIN_BLOB_BYTES) {
        setError(
          "Recording was too short or empty. Record again for ~10–20s with a full left→front→right turn."
        );
        setRecording(false);
        setGuidePhase("idle");
        return;
      }

      setOrbitVideo(blob, `orbit-${Date.now()}.webm`);
      setOrbitCaptureQuality({
        coverage: coverageSnapshotRef.current,
        filledYawBuckets: [...yawBucketsRef.current],
        capturedAt: Date.now()
      });

      let still = frontStillRef.current;
      if (!still && videoRef.current) {
        still = await captureVideoStill(videoRef.current);
      }
      const leftStill = leftStillRef.current;
      const rightStill = rightStillRef.current;

      if (still) {
        await uploadBlob(still, `orbit-front-${Date.now()}.jpg`, "front");
      }
      if (leftStill) {
        await uploadBlob(leftStill, `orbit-left-${Date.now()}.jpg`, "left_profile");
      }
      if (rightStill) {
        await uploadBlob(
          rightStill,
          `orbit-right-${Date.now()}.jpg`,
          "right_profile"
        );
      }

      setRecording(false);
      setGuidePhase("done");
      const profileNote =
        leftStill && rightStill
          ? " Front and both profiles saved for 2D."
          : leftStill || rightStill
            ? " Front saved; one profile was weak — turn farther next time."
            : " Front saved; turn farther left/right next time for profile views.";
      setGuideHint(
        still
          ? `Capture complete — detecting angles from the video…${profileNote}`
          : "Orbit saved, but 2D needs a frontal still — face the camera mid-turn and record again."
      );
      stopCamera();
      setOpen(false);
    },
    [setOrbitCaptureQuality, setOrbitVideo, stopCamera, uploadBlob]
  );

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;

    chunksRef.current = [];
    frontStillRef.current = null;
    frontBestAbsYawRef.current = Infinity;
    leftStillRef.current = null;
    rightStillRef.current = null;
    leftBestScoreRef.current = -Infinity;
    rightBestScoreRef.current = -Infinity;
    yawBucketsRef.current = [];
    coverageSnapshotRef.current = EMPTY_COVERAGE;
    setError(null);
    setElapsed(0);
    setCoverage(EMPTY_COVERAGE);
    setLiveYaw(null);
    setGuidePhase("left");
    setGuideHint("Turn LEFT until your left ear and temple are clear");

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const recorder = new MediaRecorder(stream, { mimeType });
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: "video/webm" });
      void finishRecording(blob);
    };

    recorderRef.current = recorder;
    recorder.start(250);
    setRecording(true);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const handleVideoSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setOrbitVideo(file, file.name);
    setOpen(false);
  };

  return (
    <div className={cn("w-full", className)}>
      {hero ? (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Button
              type="button"
              onClick={() => setOpen(true)}
              className="h-11 flex-1 gap-2 text-sm font-semibold"
            >
              <Video className="h-4 w-4" />
              Record orbit
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => videoFileInputRef.current?.click()}
              className="h-11 shrink-0 gap-1.5 px-3 text-xs font-semibold"
              title="Upload pre-recorded video file (.mp4, .webm)"
            >
              <Upload className="h-4 w-4" />
              Upload video
            </Button>
          </div>
          {orbitVideo && (
            <p className="text-center text-[11px] text-emerald-300">
              Orbit ready ({Math.round(orbitVideo.size / 1024)} KB) —
              reconstructing…
            </p>
          )}
          {error && !open && (
            <p className="text-center text-[11px] text-red-300">{error}</p>
          )}
        </div>
      ) : (
        <div
          className={cn(
            compact
              ? "flex items-center gap-2"
              : "rounded-xl border border-primary/30 bg-panel/90 p-4"
          )}
        >
          <div
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2",
              !compact && "flex-col items-stretch gap-0"
            )}
          >
            {compact ? (
              <>
                <span className="shrink-0 text-[11px] font-medium text-foreground">
                  Orbit
                </span>
                <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setOrbitCaptureMode("facial")}
                    className={cn(
                      "shrink-0 rounded px-1.5 py-0.5 text-[10px] transition-colors",
                      orbitCaptureMode === "facial"
                        ? "bg-primary/20 text-primary"
                        : "text-muted-foreground hover:bg-panel-elevated"
                    )}
                  >
                    Facial
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrbitCaptureMode("full360")}
                    className={cn(
                      "shrink-0 rounded px-1.5 py-0.5 text-[10px] transition-colors",
                      orbitCaptureMode === "full360"
                        ? "bg-primary/20 text-primary"
                        : "text-muted-foreground hover:bg-panel-elevated"
                    )}
                  >
                    360/HQ
                  </button>
                  {orbitVideo && (
                    <span className="truncate text-[10px] text-emerald-400">
                      Ready ({Math.round(orbitVideo.size / 1024)} KB)
                    </span>
                  )}
                  {error && !open && (
                    <span className="truncate text-[10px] text-red-300">
                      {error}
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => videoFileInputRef.current?.click()}
                  className="h-7 shrink-0 gap-1 px-2 text-[11px]"
                  title="Upload pre-recorded orbit video"
                >
                  <Upload className="h-3 w-3" />
                  Upload
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setOpen(true)}
                  className="h-7 shrink-0 gap-1.5 px-2 text-[11px]"
                >
                  <Video className="h-3 w-3" />
                  {orbitVideo ? "Re-record" : "Record"}
                </Button>
              </>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-foreground">
                    Orbit video (recommended)
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Record one continuous turn left → front → right
                    {orbitCaptureMode === "full360"
                      ? " and keep circling for a full orbit (~30–45s)."
                      : " past the ears (~15–28s)."}{" "}
                    Angles are detected from the finished video on the server.
                    Keep the chin level — no nodding.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOrbitCaptureMode("facial")}
                      className={cn(
                        "rounded-md px-2 py-1 text-[10px] transition-colors",
                        orbitCaptureMode === "facial"
                          ? "bg-primary/20 text-primary"
                          : "text-muted-foreground hover:bg-panel-elevated"
                      )}
                    >
                      Facial head
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrbitCaptureMode("full360")}
                      className={cn(
                        "rounded-md px-2 py-1 text-[10px] transition-colors",
                        orbitCaptureMode === "full360"
                          ? "bg-primary/20 text-primary"
                          : "text-muted-foreground hover:bg-panel-elevated"
                      )}
                    >
                      Full 360 / HQ
                    </button>
                    <span className="text-[10px] text-muted-foreground">
                      {orbitCaptureMode === "full360"
                        ? "True rear coverage needs CUDA + HQ; otherwise wider FLAME sides only."
                        : "Face → ears → neck (not a complete cranium)."}
                    </span>
                  </div>
                  <OrbitCaptureWarnings className="mt-3" />
                  {orbitVideo && (
                    <p className="mt-2 text-[11px] text-emerald-300">
                      Orbit video ready ({Math.round(orbitVideo.size / 1024)} KB)
                      — reconstructing…
                    </p>
                  )}
                  {error && !open && (
                    <p className="mt-2 text-[11px] text-red-300">{error}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => videoFileInputRef.current?.click()}
                    className="shrink-0 gap-1.5 text-xs"
                    title="Upload pre-recorded video file"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload video
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setOpen(true)}
                    className="shrink-0 gap-2 text-xs"
                  >
                    <Video className="h-3.5 w-3.5" />
                    Record orbit
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4">
          <div className="flex h-[min(100dvh,720px)] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-border bg-panel shadow-2xl sm:h-[min(85dvh,640px)] sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">Orbit capture</h2>
              </div>
              <button
                type="button"
                onClick={close}
                className="rounded p-1 text-muted-foreground hover:bg-panel-elevated"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Preview fills leftover height; Start/Stop stay pinned below. */}
            <div className="relative min-h-0 flex-1 bg-black">
              <video
                ref={videoRef}
                className={cn(
                  "h-full w-full object-cover",
                  mirrorPreview && "-scale-x-100"
                )}
                playsInline
                muted
              />
              <div className="pointer-events-none absolute bottom-2 right-2">
                <OrbitHeadSchematic
                  coverage={coverage}
                  yawDeg={recording ? liveYaw : null}
                  activeHint={null}
                  compact
                  className="border border-white/15 bg-black/55 backdrop-blur-sm"
                />
              </div>
              <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/55 to-transparent px-3 py-2">
                <p className="text-xs font-medium text-white">
                  {guidePhase === "done" ? "Capture complete" : guideHint}
                </p>
                {recording && (
                  <p className="text-[11px] text-white/80">
                    {elapsed}s / {maxRecordSeconds}s
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0 space-y-2 border-t border-border bg-panel px-3 py-3">
              <CameraDeviceSelect
                devices={devices}
                value={deviceId}
                disabled={recording}
                onChange={setDeviceId}
              />
              {error && <p className="text-xs text-red-300">{error}</p>}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={close}
                  className="shrink-0"
                >
                  Cancel
                </Button>
                {!recording ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => videoFileInputRef.current?.click()}
                      className="h-11 shrink-0 gap-1.5 px-3 text-xs font-semibold"
                      title="Upload video file (.mp4, .webm) instead of recording"
                    >
                      <Upload className="h-4 w-4" />
                      Upload file
                    </Button>
                    <Button
                      type="button"
                      disabled={!isReady}
                      onClick={startRecording}
                      className="h-11 flex-1 gap-2 text-sm font-semibold"
                    >
                      <Video className="h-4 w-4" />
                      {isReady ? "Start recording" : "Starting camera…"}
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    onClick={stopRecording}
                    className="h-11 flex-1 gap-2 text-sm font-semibold"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Stop ({elapsed}s)
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <input
        ref={videoFileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        className="hidden"
        onChange={handleVideoSelected}
      />
    </div>
  );
}
