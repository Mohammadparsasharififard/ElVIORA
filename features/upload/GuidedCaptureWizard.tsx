"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, ChevronRight, X } from "lucide-react";

import {
  estimateYawFromMatrix,
  headPoseHint,
  HEAD_POSE_TARGETS,
  isYawInTarget
} from "@/features/analysis/head-pose";
import { Button } from "@/components/ui/button";
import { CameraDeviceSelect } from "@/features/upload/CameraDeviceSelect";
import { openCameraStream, isFrontFacingDevice } from "@/features/upload/camera-devices";
import { useCameraDeviceSelection } from "@/features/upload/useCameraDeviceSelection";
import {
  PORTRAIT_VIEWS,
  PORTRAIT_VIEW_LABELS,
  type PortraitView
} from "@/features/upload/types";
import { cn } from "@/lib/cn";
import { useUploadStore } from "@/store/upload-store";

type WizardStep = PortraitView | "review";

const WIZARD_STEPS: WizardStep[] = [...PORTRAIT_VIEWS, "review"];

export function GuidedCaptureWizard() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stableSinceRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const [stepIndex, setStepIndex] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [yaw, setYaw] = useState(0);
  const [hint, setHint] = useState("");
  const [autoCapturing, setAutoCapturing] = useState(false);

  const isOpen = useUploadStore((state) => state.isGuidedWizardOpen);
  const status = useUploadStore((state) => state.status);
  const captureSet = useUploadStore((state) => state.captureSet);
  const setGuidedWizardOpen = useUploadStore(
    (state) => state.setGuidedWizardOpen
  );
  const uploadBlob = useUploadStore((state) => state.uploadBlob);
  const {
    devices,
    deviceId,
    setDeviceId,
    devicesError,
    ready: devicesReady
  } = useCameraDeviceSelection(isOpen);
  const mirrorPreview = isFrontFacingDevice(devices, deviceId);

  const currentStep = WIZARD_STEPS[stepIndex];
  const currentView = currentStep === "review" ? null : currentStep;

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setIsReady(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const captureFrame = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !currentView) {
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.92);
    });

    if (!blob) {
      return;
    }

    setAutoCapturing(true);
    await uploadBlob(blob, `guided-${currentView}-${Date.now()}.jpg`, currentView);
    setAutoCapturing(false);
    stableSinceRef.current = null;

    if (stepIndex < WIZARD_STEPS.length - 1) {
      setStepIndex((value) => value + 1);
    }
  }, [currentView, stepIndex, uploadBlob]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCameraError(null);
      setStepIndex(0);
      setYaw(0);
      setHint("");
      return;
    }

    if (!devicesReady) {
      return;
    }

    let cancelled = false;
    setIsReady(false);

    const startCamera = async () => {
      try {
        const stream = await openCameraStream({
          deviceId,
          width: 1280,
          height: 960
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setIsReady(true);
        }
      } catch {
        setCameraError(
          devicesError ||
            "Unable to access the camera. Check browser permissions, or pick your Phone Link / virtual camera below."
        );
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, devicesReady, deviceId, devicesError, stopCamera]);

  useEffect(() => {
    if (!isOpen || !isReady || !currentView || currentStep === "review") {
      return;
    }

    let cancelled = false;

    const pollPose = async () => {
      if (cancelled) {
        return;
      }

      const video = videoRef.current;
      if (!video) {
        rafRef.current = requestAnimationFrame(() => {
          void pollPose();
        });
        return;
      }

      try {
        const { detectFaceLandmarks } = await import(
          "@/features/analysis/detect-face"
        );
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const context = canvas.getContext("2d");
        if (!context) {
          return;
        }

        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const image = new Image();
        image.src = canvas.toDataURL("image/jpeg", 0.8);
        await new Promise<void>((resolve) => {
          image.onload = () => resolve();
        });

        const result = await detectFaceLandmarks(image);
        if (result.transformationMatrix) {
          const nextYaw = estimateYawFromMatrix(result.transformationMatrix);
          setYaw(nextYaw);
          setHint(headPoseHint(nextYaw, currentView));

          if (isYawInTarget(nextYaw, currentView)) {
            if (stableSinceRef.current === null) {
              stableSinceRef.current = Date.now();
            } else if (
              Date.now() - stableSinceRef.current >= 500 &&
              !autoCapturing &&
              status !== "processing"
            ) {
              await captureFrame();
            }
          } else {
            stableSinceRef.current = null;
          }
        }
      } catch {
        setHint(HEAD_POSE_TARGETS[currentView].label);
        stableSinceRef.current = null;
      }

      rafRef.current = requestAnimationFrame(() => {
        void pollPose();
      });
    };

    void pollPose();

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [
    autoCapturing,
    captureFrame,
    currentStep,
    currentView,
    isOpen,
    isReady,
    status
  ]);

  const handleClose = () => {
    setGuidedWizardOpen(false);
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-panel shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Guided 3D capture</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded p-1 text-muted-foreground hover:bg-panel-elevated hover:text-foreground"
            aria-label="Close wizard"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-border/60 px-4 py-2">
          {WIZARD_STEPS.map((step, index) => (
            <div
              key={step}
              className={cn(
                "flex items-center gap-1 text-[11px]",
                index === stepIndex
                  ? "text-primary"
                  : index < stepIndex
                    ? "text-foreground"
                    : "text-muted-foreground"
              )}
            >
              {index > 0 && <ChevronRight className="h-3 w-3 opacity-50" />}
              <span>
                {step === "review"
                  ? "Review"
                  : PORTRAIT_VIEW_LABELS[step]}
              </span>
              {step !== "review" && captureSet[step] && (
                <Check className="h-3 w-3 text-primary" />
              )}
            </div>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {currentStep === "review" ? (
            <div>
              <p className="mb-4 text-xs text-muted-foreground">
                Review captured views. Add missing profiles for better 3D side
                detail.
              </p>
              <div className="grid grid-cols-3 gap-3">
                {PORTRAIT_VIEWS.map((view) => (
                  <div key={view} className="rounded-lg border border-border/60 p-2">
                    <p className="text-[11px] font-medium">
                      {PORTRAIT_VIEW_LABELS[view]}
                    </p>
                    <div className="mt-2 aspect-[3/4] overflow-hidden rounded bg-black/30">
                      {captureSet[view] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={captureSet[view]!.url}
                          alt={PORTRAIT_VIEW_LABELS[view]}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[10px] text-muted-foreground">
                          Missing
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="overflow-hidden rounded-xl border border-border bg-black">
                <video
                  ref={videoRef}
                  className={cn(
                    "aspect-[4/3] w-full object-cover",
                    mirrorPreview && "-scale-x-100"
                  )}
                  playsInline
                  muted
                />
              </div>

              <CameraDeviceSelect
                className="mt-3"
                devices={devices}
                value={deviceId}
                disabled={autoCapturing}
                onChange={setDeviceId}
              />

              <div className="mt-3 rounded-md border border-border/60 bg-panel-elevated px-3 py-2">
                <p className="text-xs font-medium text-foreground">
                  {HEAD_POSE_TARGETS[currentView!].label}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {hint || "Align your head with the guide"}
                </p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  Yaw: {yaw.toFixed(0)}° · Auto-capture when held steady
                </p>
              </div>
            </>
          )}

          {cameraError && (
            <p className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {cameraError}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-4 py-3">
          <Button type="button" variant="outline" onClick={handleClose}>
            {currentStep === "review" ? "Done" : "Cancel"}
          </Button>
          {currentStep !== "review" && (
            <Button
              type="button"
              disabled={!isReady || status === "processing" || autoCapturing}
              onClick={() => void captureFrame()}
            >
              {status === "processing" || autoCapturing
                ? "Capturing..."
                : "Capture now"}
            </Button>
          )}
          {currentStep === "review" && (
            <Button type="button" onClick={handleClose}>
              Start planning
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
