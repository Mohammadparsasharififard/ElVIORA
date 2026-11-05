"use client";

import { useCallback, useRef, useState } from "react";
import { Columns2, MoveHorizontal } from "lucide-react";

import { useWarpedPhoto } from "@/features/hybrid-engine/hooks/useWarpedPhoto";
import { cn } from "@/lib/cn";
import { useHybridStore } from "@/store/hybrid-store";

type PresentationMode = "slider" | "sideBySide";

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <p className="max-w-sm text-center text-xs text-muted-foreground">
        {message}
      </p>
    </div>
  );
}

function SliderView({
  beforeUrl,
  afterUrl
}: {
  beforeUrl: string;
  afterUrl: string;
}) {
  const [position, setPosition] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = useCallback((clientX: number) => {
    const bounds = containerRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width === 0) {
      return;
    }
    const ratio = ((clientX - bounds.left) / bounds.width) * 100;
    setPosition(Math.min(100, Math.max(0, ratio)));
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative mx-auto h-full max-h-full w-fit max-w-full cursor-ew-resize select-none overflow-hidden rounded-lg"
      onPointerDown={(event) => {
        draggingRef.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        updateFromClientX(event.clientX);
      }}
      onPointerMove={(event) => {
        if (draggingRef.current) {
          updateFromClientX(event.clientX);
        }
      }}
      onPointerUp={(event) => {
        draggingRef.current = false;
        event.currentTarget.releasePointerCapture(event.pointerId);
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={beforeUrl}
        alt="Before"
        className="block h-full max-h-full w-auto object-contain"
        draggable={false}
      />
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 0 0 ${position}%)` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={afterUrl}
          alt="After"
          className="block h-full max-h-full w-auto object-contain"
          draggable={false}
        />
      </div>
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/80 shadow-[0_0_8px_rgba(0,0,0,0.6)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800">
          <MoveHorizontal className="h-3.5 w-3.5" />
        </div>
      </div>
      <span className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
        Before
      </span>
      <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
        Simulated
      </span>
    </div>
  );
}

function SideBySideView({
  beforeUrl,
  afterUrl
}: {
  beforeUrl: string;
  afterUrl: string;
}) {
  return (
    <div className="flex h-full min-h-0 items-center justify-center gap-3">
      {[
        { url: beforeUrl, label: "Before" },
        { url: afterUrl, label: "Simulated" }
      ].map((panel) => (
        <figure key={panel.label} className="relative h-full min-h-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={panel.url}
            alt={panel.label}
            className="block h-full max-h-full w-auto rounded-lg object-contain"
            draggable={false}
          />
          <figcaption className="absolute bottom-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
            {panel.label}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

/**
 * The patient-facing result: their own photograph, with their own skin and
 * lighting, warped by the anatomical edit made on the fitted mesh.
 */
export function BeforeAfterPanel() {
  const [presentation, setPresentation] = useState<PresentationMode>("slider");
  const { beforeUrl, afterUrl, available, rendering } = useWarpedPhoto();
  const reconstructionWarning = useHybridStore(
    (state) => state.reconstructionWarning
  );

  return (
    <main
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas"
      aria-label="Photoreal before and after"
    >
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border/60 bg-panel/80 px-3">
        <span className="text-[11px] text-muted-foreground">
          Patient photo warped by the 3D plan
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            title="Comparison slider"
            onClick={() => setPresentation("slider")}
            className={cn(
              "rounded p-1 transition-colors hover:bg-panel-elevated",
              presentation === "slider" ? "text-primary" : "text-muted-foreground"
            )}
          >
            <MoveHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Side by side"
            onClick={() => setPresentation("sideBySide")}
            className={cn(
              "rounded p-1 transition-colors hover:bg-panel-elevated",
              presentation === "sideBySide"
                ? "text-primary"
                : "text-muted-foreground"
            )}
          >
            <Columns2 className="h-3.5 w-3.5" />
          </button>
          {rendering && (
            <span className="ml-1 text-[10px] text-muted-foreground">
              rendering…
            </span>
          )}
        </div>
      </div>

      {reconstructionWarning && (
        <p className="shrink-0 border-b border-amber-500/20 bg-amber-500/10 px-3 py-1 text-[10px] text-amber-200">
          {reconstructionWarning}
        </p>
      )}

      <div className="min-h-0 flex-1 p-4">
        {!available ? (
          <EmptyState message="No fitted photograph yet. Record an orbit video so the fit can calibrate a camera for the frontal frame — that camera is what ties the 3D edit back to the photo." />
        ) : !beforeUrl ? (
          <EmptyState message="Preparing the frontal frame…" />
        ) : !afterUrl ? (
          <div className="flex h-full min-h-0 flex-col items-center justify-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={beforeUrl}
              alt="Before"
              className="block min-h-0 max-h-full w-auto rounded-lg object-contain"
              draggable={false}
            />
            <p className="text-[10px] text-muted-foreground">
              No procedure is moving tissue yet, so the photo is unchanged.
            </p>
          </div>
        ) : presentation === "slider" ? (
          <SliderView beforeUrl={beforeUrl} afterUrl={afterUrl} />
        ) : (
          <SideBySideView beforeUrl={beforeUrl} afterUrl={afterUrl} />
        )}
      </div>

      <p className="shrink-0 border-t border-border/50 bg-panel/60 px-3 py-1.5 text-[10px] text-muted-foreground">
        Visual simulation only — not a clinical outcome guarantee
      </p>
    </main>
  );
}
