"use client";

import type { ReactNode } from "react";
import { BookOpen, Box, Loader2, Network, ScanFace, Shapes } from "lucide-react";

import { HARMONY_FILLER_GUIDE } from "@/features/analysis/harmony/filler-regions-guide";
import { Panel } from "@/features/editor/components/Panel";
import { MultiViewCapturePanel } from "@/features/upload/MultiViewCapturePanel";
import { cn } from "@/lib/cn";
import { useAnalysisStore } from "@/store/analysis-store";
import { useUploadStore } from "@/store/upload-store";

interface OverlayToggleProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  icon: ReactNode;
  onChange: (checked: boolean) => void;
}

function OverlayToggle({
  id,
  label,
  description,
  checked,
  disabled = false,
  icon,
  onChange
}: OverlayToggleProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border border-border/70 px-3 py-2.5 transition-colors",
        disabled
          ? "cursor-not-allowed opacity-50"
          : "hover:border-border hover:bg-panel-elevated/60"
      )}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed"
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <span className="text-primary">{icon}</span>
          {label}
        </span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
          {description}
        </span>
      </span>
    </label>
  );
}

export function AnalysisPanel() {
  const portrait = useUploadStore((state) => state.portrait);
  const captureSet = useUploadStore((state) => state.captureSet);
  const face = useAnalysisStore((state) => state.face);
  const analysisView = useAnalysisStore((state) => state.analysisView);
  const status = useAnalysisStore((state) => state.status);
  const error = useAnalysisStore((state) => state.error);
  const measurements = useAnalysisStore((state) => state.measurements);
  const showMesh = useAnalysisStore((state) => state.showMesh);
  const showLandmarks = useAnalysisStore((state) => state.showLandmarks);
  const showBoundingBox = useAnalysisStore((state) => state.showBoundingBox);
  const showFrontalDiagram = useAnalysisStore((state) => state.showFrontalDiagram);
  const showProfileDiagram = useAnalysisStore((state) => state.showProfileDiagram);
  const showHarmonyGuide = useAnalysisStore((state) => state.showHarmonyGuide);
  const setShowMesh = useAnalysisStore((state) => state.setShowMesh);
  const setShowLandmarks = useAnalysisStore((state) => state.setShowLandmarks);
  const setShowBoundingBox = useAnalysisStore((state) => state.setShowBoundingBox);
  const setShowFrontalDiagram = useAnalysisStore(
    (state) => state.setShowFrontalDiagram
  );
  const setShowProfileDiagram = useAnalysisStore(
    (state) => state.setShowProfileDiagram
  );
  const setShowHarmonyGuide = useAnalysisStore((state) => state.setShowHarmonyGuide);

  const isDetecting = status === "loading" || status === "detecting";
  const overlaysEnabled = Boolean(face) && !isDetecting;
  const checklist = measurements?.clinical?.examChecklist ?? [];

  return (
    <Panel title="Analysis" className="border-0 border-b border-border">
      <div className="space-y-3 p-3">
        {!portrait && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Upload a frontal portrait to run Chapter 5 filler facial analysis
            (widths, ratios, Willis, cardinal sites) with Arnett-scaled metrics.
          </p>
        )}

        {portrait && isDetecting && (
          <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-panel-elevated/40 px-3 py-2.5">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
            <p className="text-xs text-muted-foreground">Detecting face...</p>
          </div>
        )}

        {portrait && error && (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}

        {face && !isDetecting && (
          <div className="rounded-lg border border-border/70 bg-panel-elevated/40 px-3 py-2">
            <p className="text-xs font-medium text-foreground">Face detected</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {face.landmarks.length} landmarks ·{" "}
              {Math.round(face.confidence * 100)}% confidence
            </p>
          </div>
        )}

        {portrait && (
          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Capture views
            </p>
            <MultiViewCapturePanel compact />
            {captureSet.left_profile &&
              captureSet.right_profile &&
              analysisView === "front" && (
                <p className="text-[10px] leading-snug text-emerald-400">
                  Profiles ready — switch canvas to L/R and enable Profile ABC.
                </p>
              )}
            {analysisView !== "front" && (
              <p className="text-[10px] text-primary">
                Viewing {analysisView === "left_profile" ? "left" : "right"}{" "}
                profile
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Overlays
          </p>

          <OverlayToggle
            id="show-mesh"
            label="Face mesh"
            description="Tessellation lines showing facial structure for planning."
            checked={showMesh}
            disabled={!overlaysEnabled}
            icon={<Network className="h-3 w-3" />}
            onChange={setShowMesh}
          />

          <OverlayToggle
            id="show-landmarks"
            label="Landmarks"
            description="Individual landmark points used for measurements."
            checked={showLandmarks}
            disabled={!overlaysEnabled}
            icon={<ScanFace className="h-3 w-3" />}
            onChange={setShowLandmarks}
          />

          <OverlayToggle
            id="show-bounding-box"
            label="Bounding box"
            description="Rectangle around the detected face region."
            checked={showBoundingBox}
            disabled={!overlaysEnabled}
            icon={<Box className="h-3 w-3" />}
            onChange={setShowBoundingBox}
          />

          <OverlayToggle
            id="show-frontal-diagram"
            label="Frontal harmony guide"
            description="Fits Tr · Ft · Zy · Go · Mel′ · Me′ (plus median cascade) to the detected face."
            checked={showFrontalDiagram}
            disabled={!overlaysEnabled}
            icon={<Shapes className="h-3 w-3" />}
            onChange={setShowFrontalDiagram}
          />

          <OverlayToggle
            id="show-profile-diagram"
            label="Profile ABC guide"
            description="Switch to L/R profile stills above, then enable — fits A/B/C to Sn vertical."
            checked={showProfileDiagram}
            disabled={!overlaysEnabled}
            icon={<Shapes className="h-3 w-3" />}
            onChange={setShowProfileDiagram}
          />

          <OverlayToggle
            id="show-harmony-guide"
            label="Filler harmony guide"
            description="Chapter 5 analysis sites + dose-diagram planning notes (consultation only)."
            checked={showHarmonyGuide}
            disabled={false}
            icon={<BookOpen className="h-3 w-3" />}
            onChange={setShowHarmonyGuide}
          />
        </div>

        {showFrontalDiagram && overlaysEnabled && (
          <div className="rounded-lg border border-border/70 bg-panel-elevated/30 px-3 py-2">
            <p className="text-[11px] font-medium text-foreground">
              Cephalometric fit points (Ch.5 Table 5-1)
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
              Injectable: G′ · N · AN · Sn · B′ · Gn′ · Me′ · Ft · Zy · Go · Mel′.
              Landmark only: Tr · Oph · St. Outline: Tr → Ft → Zy → Go → Mel′ → Me′.
            </p>
          </div>
        )}

        {checklist.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Ch.5 clinical exam
            </p>
            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {checklist.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-border/70 bg-panel-elevated/30 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-foreground">
                      {item.label}
                    </p>
                    <span
                      className={cn(
                        "text-[10px] uppercase tracking-wide",
                        item.level === "ok" && "text-emerald-400",
                        item.level === "review" && "text-amber-400",
                        item.level === "info" && "text-muted-foreground"
                      )}
                    >
                      {item.section}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {measurements?.clinical?.planningHints &&
          measurements.clinical.planningHints.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Planning suggestions (Ch.5)
              </p>
              <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                {measurements.clinical.planningHints
                  .filter((h) => h.level !== "info" || h.id === "philosophy")
                  .slice(0, 14)
                  .map((hint) => (
                    <div
                      key={hint.id}
                      className="rounded-md border border-border/60 px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-medium text-foreground">
                          {hint.title}
                        </p>
                        <span
                          className={cn(
                            "text-[9px] uppercase tracking-wide",
                            hint.level === "caution" && "text-red-300",
                            hint.level === "review" && "text-amber-400",
                            hint.level === "ok" && "text-emerald-400",
                            hint.level === "info" && "text-muted-foreground"
                          )}
                        >
                          {hint.level}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-muted-foreground">
                        {hint.detail}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          )}

        {showHarmonyGuide && (
          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Filler sites (Ch.5 + dose diagram)
            </p>
            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {HARMONY_FILLER_GUIDE.map((item) => (
                <div
                  key={`${item.regionId}-${item.label}`}
                  className="rounded-md border border-border/60 px-2.5 py-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-foreground">
                      {item.label}
                    </p>
                    <span className="text-[9px] uppercase tracking-wide text-muted-foreground">
                      {item.source}
                    </span>
                  </div>
                  <p className="text-[10px] text-primary">{item.volumeHint}</p>
                  {item.objectives && (
                    <p className="mt-0.5 text-[10px] leading-relaxed text-muted-foreground">
                      {item.objectives}
                    </p>
                  )}
                  <p className="text-[10px] text-muted-foreground">
                    {item.productExamples}
                  </p>
                  {item.caution && (
                    <p className="mt-0.5 text-[10px] text-amber-400">{item.caution}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Overlays and Chapter 5 references are visual planning aids for
          consultation only — not diagnostic or guaranteed clinical outcomes.
          Nasal danger anatomy is deferred to Chapter 7 of the source text.
        </p>
      </div>
    </Panel>
  );
}
