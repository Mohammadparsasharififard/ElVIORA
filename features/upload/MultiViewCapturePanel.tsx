"use client";

import { useRef, type ChangeEvent, type DragEvent } from "react";
import { Camera, Check, ImagePlus, Trash2, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ACCEPT_ATTRIBUTE } from "@/features/upload/constants";
import {
  PORTRAIT_VIEWS,
  PORTRAIT_VIEW_LABELS,
  type PortraitView
} from "@/features/upload/types";
import { OrbitVideoCapture } from "@/features/upload/OrbitVideoCapture";
import { cn } from "@/lib/cn";
import { useAnalysisStore } from "@/store/analysis-store";
import { useUploadStore } from "@/store/upload-store";

interface CaptureSlotProps {
  view: PortraitView;
  required?: boolean;
  compact?: boolean;
}

function CaptureSlot({
  view,
  required = false,
  compact = false
}: CaptureSlotProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const portrait = useUploadStore((state) => state.captureSet[view]);
  const status = useUploadStore((state) => state.status);
  const uploadFile = useUploadStore((state) => state.uploadFile);
  const clearCaptureView = useUploadStore((state) => state.clearCaptureView);
  const setCameraOpen = useUploadStore((state) => state.setCameraOpen);
  const setGuidedWizardTargetView = useUploadStore(
    (state) => state.setGuidedWizardTargetView
  );
  const viewStatus = useAnalysisStore((state) => state.viewStatus[view]);

  const isProcessing = status === "processing";
  const hasFace = viewStatus === "ready";

  const handleFile = async (file: File) => {
    await uploadFile(file, view);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      await handleFile(file);
    }
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file) {
      await handleFile(file);
    }
  };

  const openCamera = () => {
    setGuidedWizardTargetView(view);
    setCameraOpen(true);
  };

  if (compact) {
    return (
      <div
        className={cn(
          "flex items-center gap-2 rounded-lg border border-border/70 bg-panel/80 p-2",
          portrait && hasFace && "border-primary/40"
        )}
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
      >
        <div className="relative h-12 w-10 shrink-0 overflow-hidden rounded-md border border-border/60 bg-black/30">
          {portrait ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={portrait.url}
              alt={PORTRAIT_VIEW_LABELS[view]}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <ImagePlus className="h-3.5 w-3.5 opacity-50" />
            </div>
          )}
          {portrait && hasFace && (
            <div className="absolute right-0.5 top-0.5 rounded-full bg-primary p-0.5 text-primary-foreground">
              <Check className="h-2 w-2" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-medium text-foreground">
            {PORTRAIT_VIEW_LABELS[view]}
            {required && <span className="text-primary"> *</span>}
          </p>
          <p className="truncate text-[10px] text-muted-foreground">
            {portrait
              ? hasFace
                ? "Ready"
                : "Detecting…"
              : "From orbit or add still"}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title="Upload"
            disabled={isProcessing}
            onClick={() => fileInputRef.current?.click()}
            className="rounded p-1.5 text-muted-foreground hover:bg-panel-elevated hover:text-foreground disabled:opacity-40"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Camera"
            disabled={isProcessing}
            onClick={openCamera}
            className="rounded p-1.5 text-muted-foreground hover:bg-panel-elevated hover:text-foreground disabled:opacity-40"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
          {portrait && (
            <button
              type="button"
              title="Remove"
              onClick={() => clearCaptureView(view)}
              className="rounded p-1.5 text-muted-foreground hover:bg-panel-elevated hover:text-foreground"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          className="hidden"
          onChange={handleFileChange}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col rounded-xl border border-border/70 bg-panel/80 p-3",
        portrait && hasFace && "border-primary/40"
      )}
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-foreground">
            {PORTRAIT_VIEW_LABELS[view]}
            {required && <span className="text-primary"> *</span>}
          </p>
          <p className="truncate text-[10px] text-muted-foreground">
            {portrait ? portrait.fileName : "Drop image or use camera"}
          </p>
        </div>
        {portrait && (
          <button
            type="button"
            title="Remove"
            onClick={() => clearCaptureView(view)}
            className="rounded p-1 text-muted-foreground hover:bg-panel-elevated hover:text-foreground"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="relative mt-3 aspect-[3/4] overflow-hidden rounded-lg border border-border/60 bg-black/30">
        {portrait ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={portrait.url}
            alt={PORTRAIT_VIEW_LABELS[view]}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
            <ImagePlus className="h-6 w-6 opacity-60" />
            <span className="text-[10px]">No image</span>
          </div>
        )}

        {portrait && hasFace && (
          <div className="absolute right-2 top-2 rounded-full bg-primary/90 p-1 text-primary-foreground">
            <Check className="h-3 w-3" />
          </div>
        )}
      </div>

      <div className="mt-3 flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isProcessing}
          onClick={() => fileInputRef.current?.click()}
          className="flex-1 gap-1 text-[11px]"
        >
          <Upload className="h-3 w-3" />
          Upload
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isProcessing}
          onClick={openCamera}
          className="flex-1 gap-1 text-[11px]"
        >
          <Camera className="h-3 w-3" />
          Camera
        </Button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT_ATTRIBUTE}
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}

interface MultiViewCapturePanelProps {
  className?: string;
  compact?: boolean;
}

export function MultiViewCapturePanel({
  className,
  compact = false
}: MultiViewCapturePanelProps) {
  const setGuidedWizardOpen = useUploadStore(
    (state) => state.setGuidedWizardOpen
  );
  const captureSet = useUploadStore((state) => state.captureSet);
  const orbitVideo = useUploadStore((state) => state.orbitVideo);

  const capturedCount = PORTRAIT_VIEWS.filter((view) => captureSet[view]).length;

  if (compact) {
    return (
      <div className={cn("w-full space-y-2", className)}>
        <p className="text-[10px] leading-snug text-muted-foreground">
          {orbitVideo
            ? "Orbit video fills these automatically when left → front → right is clear."
            : "Record an orbit, or add each still below."}
        </p>
        <div className="flex flex-col gap-1.5">
          {PORTRAIT_VIEWS.map((view) => (
            <CaptureSlot
              key={view}
              view={view}
              required={view === "front"}
              compact
            />
          ))}
        </div>
        <p className="text-[10px] text-muted-foreground">
          {capturedCount}/{PORTRAIT_VIEWS.length} views · use canvas view switcher to inspect
        </p>
      </div>
    );
  }

  return (
    <div className={cn("w-full", className)}>
      <div className="mb-4 space-y-4">
        <OrbitVideoCapture />
        <div className="text-center">
          <h2 className="text-sm font-semibold text-foreground">
            Multi-view clinical captures (5-view protocol)
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Frontal, 45° obliques, and 90° profiles provide calibrated depth constraints.
          </p>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {capturedCount}/{PORTRAIT_VIEWS.length} views captured
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        {PORTRAIT_VIEWS.map((view) => (
          <CaptureSlot key={view} view={view} required={view === "front"} />
        ))}
      </div>

      <div className="mt-4 flex justify-center">
        <Button
          type="button"
          variant="outline"
          onClick={() => setGuidedWizardOpen(true)}
          className="gap-2 text-xs"
        >
          <Camera className="h-3.5 w-3.5" />
          Guided stills capture
        </Button>
      </div>
    </div>
  );
}
