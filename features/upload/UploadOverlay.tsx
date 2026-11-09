"use client";

import { useRef, type ChangeEvent } from "react";
import { Camera, Upload, User } from "lucide-react";

import { ACCEPT_ATTRIBUTE } from "@/features/upload/constants";
import { OrbitVideoCapture } from "@/features/upload/OrbitVideoCapture";
import { MultiViewCapturePanel } from "@/features/upload/MultiViewCapturePanel";
import { cn } from "@/lib/cn";
import { useUploadStore } from "@/store/upload-store";

interface UploadOverlayProps {
  className?: string;
}

export function UploadOverlay({ className }: UploadOverlayProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const portrait = useUploadStore((state) => state.portrait);
  const status = useUploadStore((state) => state.status);
  const error = useUploadStore((state) => state.error);
  const uploadFile = useUploadStore((state) => state.uploadFile);
  const setCameraOpen = useUploadStore((state) => state.setCameraOpen);
  const clearError = useUploadStore((state) => state.clearError);

  if (portrait) {
    return null;
  }

  const isProcessing = status === "processing";

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    await uploadFile(file, "front");
  };

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4",
        className
      )}
    >
      <div className="pointer-events-auto w-full max-w-sm animate-elv-fade-up rounded-2xl border border-primary/25 bg-panel/95 px-5 py-6 shadow-2xl backdrop-blur-md">
        <p className="text-center font-display text-2xl font-semibold tracking-[0.06em] text-foreground">
          ElVIORA
        </p>
        <p className="mt-1 text-center text-[11px] text-muted-foreground">
          Capture a full facial head for planning
        </p>
        <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
          Slow orbit · left ear → front → right ear · chin level
        </p>

        {error && (
          <div className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-left">
            <p className="text-xs text-red-300">{error}</p>
            <button
              type="button"
              onClick={clearError}
              className="mt-1 text-[11px] text-red-200 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="mt-5">
          <OrbitVideoCapture compact hero />
        </div>

        <div className="mt-3 flex justify-center gap-3 text-[11px]">
          <button
            type="button"
            disabled={isProcessing}
            onClick={async () => {
              try {
                const res = await fetch("/smoke/face.jpg");
                const blob = await res.blob();
                await useUploadStore.getState().uploadBlob(blob, "demo-patient.jpg", "front");
              } catch (e) {
                console.error("Failed to load demo portrait:", e);
              }
            }}
            className="inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:text-primary/80 hover:underline disabled:opacity-50"
            title="Load standard evaluation portrait"
          >
            <User className="h-3 w-3" />
            Load sample
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 text-muted-foreground underline-offset-2 hover:text-foreground hover:underline disabled:opacity-50"
          >
            <Upload className="h-3 w-3" />
            Upload front
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => setCameraOpen(true)}
            className="inline-flex items-center gap-1 text-muted-foreground underline-offset-2 hover:text-foreground hover:underline disabled:opacity-50"
          >
            <Camera className="h-3 w-3" />
            Front camera
          </button>
        </div>

        <details className="mt-3 border-t border-border/40 pt-2">
          <summary className="cursor-pointer text-center text-[10px] text-muted-foreground">
            More capture options
          </summary>
          <div className="mt-2">
            <MultiViewCapturePanel />
          </div>
        </details>

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          className="hidden"
          onChange={handleFileChange}
        />
      </div>
    </div>
  );
}
