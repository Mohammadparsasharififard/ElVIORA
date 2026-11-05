"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CameraDeviceSelect } from "@/features/upload/CameraDeviceSelect";
import { openCameraStream, isFrontFacingDevice } from "@/features/upload/camera-devices";
import { useCameraDeviceSelection } from "@/features/upload/useCameraDeviceSelection";
import { PORTRAIT_VIEW_LABELS } from "@/features/upload/types";
import { cn } from "@/lib/cn";
import { useUploadStore } from "@/store/upload-store";

export function CameraCaptureDialog() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const isCameraOpen = useUploadStore((state) => state.isCameraOpen);
  const status = useUploadStore((state) => state.status);
  const targetView = useUploadStore((state) => state.guidedWizardTargetView);
  const setCameraOpen = useUploadStore((state) => state.setCameraOpen);
  const setGuidedWizardTargetView = useUploadStore(
    (state) => state.setGuidedWizardTargetView
  );
  const uploadBlob = useUploadStore((state) => state.uploadBlob);
  const {
    devices,
    deviceId,
    setDeviceId,
    devicesError,
    ready: devicesReady
  } = useCameraDeviceSelection(isCameraOpen);
  const mirrorPreview = isFrontFacingDevice(devices, deviceId);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setIsReady(false);
  }, []);

  useEffect(() => {
    if (!isCameraOpen) {
      stopCamera();
      setCameraError(null);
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
  }, [isCameraOpen, devicesReady, deviceId, devicesError, stopCamera]);

  const handleClose = () => {
    setCameraOpen(false);
    setGuidedWizardTargetView(null);
  };

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !isReady) {
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");
    if (!context) {
      setCameraError("Unable to capture the camera frame.");
      return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.92);
    });

    if (!blob) {
      setCameraError("Unable to capture the camera frame.");
      return;
    }

    const view = targetView ?? "front";
    setCameraOpen(false);
    setGuidedWizardTargetView(null);
    await uploadBlob(blob, `camera-${view}-${Date.now()}.jpg`, view);
  };

  if (!isCameraOpen) {
    return null;
  }

  const viewLabel = PORTRAIT_VIEW_LABELS[targetView ?? "front"];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-panel shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Capture {viewLabel}</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded p-1 text-muted-foreground transition-colors hover:bg-panel-elevated hover:text-foreground"
            aria-label="Close camera"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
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
            devices={devices}
            value={deviceId}
            onChange={setDeviceId}
          />

          <p className="text-xs leading-relaxed text-muted-foreground">
            Position the patient&apos;s {viewLabel.toLowerCase()} in frame.
            Captured images are used for consultation planning and visual
            simulation only.
          </p>

          {cameraError && (
            <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {cameraError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!isReady || status === "processing"}
              onClick={handleCapture}
            >
              {status === "processing" ? "Processing..." : `Capture ${viewLabel}`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
