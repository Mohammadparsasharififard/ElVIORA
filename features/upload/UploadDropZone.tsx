"use client";

import { useCallback, type DragEvent, type ReactNode } from "react";
import { Upload } from "lucide-react";

import { cn } from "@/lib/cn";
import { useUploadStore } from "@/store/upload-store";

interface UploadDropZoneProps {
  children: ReactNode;
  className?: string;
}

export function UploadDropZone({ children, className }: UploadDropZoneProps) {
  const isDragActive = useUploadStore((state) => state.isDragActive);
  const status = useUploadStore((state) => state.status);
  const uploadFile = useUploadStore((state) => state.uploadFile);
  const setDragActive = useUploadStore((state) => state.setDragActive);

  const handleDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setDragActive(true);
    },
    [setDragActive]
  );

  const handleDragLeave = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.currentTarget.contains(event.relatedTarget as Node)) {
        return;
      }

      setDragActive(false);
    },
    [setDragActive]
  );

  const handleDrop = useCallback(
    async (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setDragActive(false);

      if (status === "processing") {
        return;
      }

      const file = event.dataTransfer.files?.[0];
      if (!file) {
        return;
      }

      const isVideo =
        file.type.startsWith("video/") ||
        /\.(mp4|webm|mov)$/i.test(file.name);

      if (isVideo) {
        useUploadStore.getState().setOrbitVideo(file, file.name);
        return;
      }

      await uploadFile(file);
    },
    [setDragActive, status, uploadFile]
  );

  return (
    <div
      className={cn("relative min-h-0 flex-1", className)}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {children}

      {isDragActive && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center border-2 border-dashed border-primary bg-primary/10 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2 rounded-xl border border-primary/40 bg-panel/90 px-6 py-4">
            <Upload className="h-6 w-6 text-primary" />
            <p className="text-sm font-medium text-foreground">
              Drop portrait image or orbit video
            </p>
            <p className="text-xs text-muted-foreground">
              JPG, PNG, WebP or MP4, WebM video
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
