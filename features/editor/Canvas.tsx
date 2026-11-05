"use client";

import dynamic from "next/dynamic";

import { CameraCaptureDialog } from "@/features/upload/CameraCaptureDialog";
import { GuidedCaptureWizard } from "@/features/upload/GuidedCaptureWizard";
import { UploadDropZone } from "@/features/upload/UploadDropZone";
import { UploadOverlay } from "@/features/upload/UploadOverlay";

import { CanvasControls } from "./canvas/CanvasControls";

const EditorStage = dynamic(
  () =>
    import("./canvas/EditorStage").then((module) => ({
      default: module.EditorStage
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-0 flex-1 items-center justify-center bg-canvas text-xs text-muted-foreground">
        Loading canvas...
      </div>
    )
  }
);

export function Canvas() {
  return (
    <main
      className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-canvas"
      aria-label="Editor canvas"
    >
      <CanvasControls />
      <UploadDropZone className="flex min-h-0 flex-1 flex-col">
        <EditorStage />
        <UploadOverlay />
      </UploadDropZone>
      <CameraCaptureDialog />
      <GuidedCaptureWizard />
    </main>
  );
}
