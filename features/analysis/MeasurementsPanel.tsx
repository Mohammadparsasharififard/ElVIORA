"use client";

import { Ruler } from "lucide-react";

import {
  formatPercent,
  formatRatio
} from "@/features/analysis/measurements";
import { Panel } from "@/features/editor/components/Panel";
import { cn } from "@/lib/cn";
import { useAnalysisStore } from "@/store/analysis-store";
import { useUploadStore } from "@/store/upload-store";

interface ScoreCardProps {
  label: string;
  score: number;
  detail: string;
}

function getScoreTone(score: number): string {
  if (score >= 80) {
    return "text-emerald-400";
  }

  if (score >= 60) {
    return "text-amber-400";
  }

  return "text-red-300";
}

function arnettTone(status: string): string {
  if (status === "within") {
    return "text-emerald-400";
  }
  if (status === "short" || status === "long") {
    return "text-amber-400";
  }
  return "text-muted-foreground";
}

function ScoreCard({ label, score, detail }: ScoreCardProps) {
  return (
    <div className="rounded-lg border border-border/70 bg-panel-elevated/40 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-foreground">{label}</p>
        <p className={cn("text-sm font-semibold", getScoreTone(score))}>
          {score}
        </p>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        {detail}
      </p>
    </div>
  );
}

export function MeasurementsPanel() {
  const portrait = useUploadStore((state) => state.portrait);
  const measurements = useAnalysisStore((state) => state.measurements);
  const status = useAnalysisStore((state) => state.status);
  const showMeasurements = useAnalysisStore((state) => state.showMeasurements);
  const setShowMeasurements = useAnalysisStore(
    (state) => state.setShowMeasurements
  );

  const isDetecting = status === "loading" || status === "detecting";
  const clinical = measurements?.clinical;

  return (
    <Panel title="Measurements" className="border-0">
      <div className="space-y-3 p-3">
        {!portrait && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Upload a portrait to compute facial proportion measurements and
            Arnett soft-tissue references.
          </p>
        )}

        {portrait && isDetecting && (
          <p className="text-xs text-muted-foreground">
            Computing facial measurements...
          </p>
        )}

        {measurements && (
          <>
            <div className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-primary">
                    Harmony Score
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Planning metric for consultation visualization
                  </p>
                </div>
                <p
                  className={cn(
                    "text-2xl font-semibold",
                    getScoreTone(measurements.beautyScore)
                  )}
                >
                  {measurements.beautyScore}
                </p>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border/70 px-3 py-2 hover:bg-panel-elevated/50">
              <input
                type="checkbox"
                checked={showMeasurements}
                onChange={(event) => setShowMeasurements(event.target.checked)}
                className="h-3.5 w-3.5 accent-primary"
              />
              <span className="flex items-center gap-1.5 text-xs text-foreground">
                <Ruler className="h-3.5 w-3.5 text-primary" />
                Show measurement guides on canvas
              </span>
            </label>

            <ScoreCard
              label="Facial Thirds"
              score={measurements.thirds.balance}
              detail={`Upper ${formatPercent(measurements.thirds.upper)} · Middle ${formatPercent(measurements.thirds.middle)} · Lower ${formatPercent(measurements.thirds.lower)}`}
            />

            <ScoreCard
              label="Facial Fifths"
              score={measurements.fifths.balance}
              detail={`Segments ${measurements.fifths.segments.map((segment) => formatPercent(segment, 0)).join(" · ")}`}
            />

            <ScoreCard
              label="Golden Ratio"
              score={measurements.goldenRatio.score}
              detail={`H/W ${formatRatio(measurements.goldenRatio.faceHeightToWidth)} · Lip/Nose ${formatRatio(measurements.goldenRatio.lipToNoseWidth)}`}
            />

            <ScoreCard
              label="Symmetry"
              score={measurements.symmetry.score}
              detail={`Average left-right deviation ${formatPercent(measurements.symmetry.averageDeviation)}`}
            />

            {clinical && (
              <>
                <div className="rounded-lg border border-border/70 bg-panel-elevated/40 px-3 py-2.5">
                  <p className="text-xs font-medium text-foreground">
                    Ch.5 frontal widths
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    Ft {clinical.widths.frontotemporalMm?.toFixed(1) ?? "—"} · IPD{" "}
                    {clinical.widths.interpupillaryMm.toFixed(1)} · ICD{" "}
                    {clinical.widths.intercanthalMm.toFixed(1)} · Zy{" "}
                    {clinical.widths.bizygomaticMm.toFixed(1)} · Interalar{" "}
                    {clinical.widths.interalarMm.toFixed(1)} · Go{" "}
                    {clinical.widths.bigonialMm.toFixed(1)} · Commissure{" "}
                    {clinical.widths.commissureMm.toFixed(1)} mm
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Shape {clinical.faceShapeHint}
                    {clinical.facialTypeHint
                      ? ` · ${clinical.facialTypeHint}`
                      : ""}{" "}
                    · Jaw {clinical.jawlineDefinition} · Midline{" "}
                    {clinical.midlineHint}
                    {clinical.mouthWidthHint
                      ? ` · Mouth ${clinical.mouthWidthHint}`
                      : ""}
                    {clinical.nasalWidthHint
                      ? ` · Nose ${clinical.nasalWidthHint}`
                      : ""}
                    {clinical.masseterHypertrophyFlag
                      ? " · Masseter flag"
                      : ""}
                  </p>
                </div>

                {clinical.ratios && (
                  <div className="rounded-lg border border-border/70 bg-panel-elevated/40 px-3 py-2.5">
                    <p className="text-xs font-medium text-foreground">
                      Ch.5 ratios & Willis
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      Go/Zy {(clinical.ratios.goOverZy * 100).toFixed(0)}% ·
                      Zy−Go {(clinical.ratios.zyMinusGoPct * 100).toFixed(1)}% ·
                      Ft/Zy {(clinical.ratios.ftOverZy * 100).toFixed(0)}% · H/Zy{" "}
                      {clinical.ratios.heightOverZy.toFixed(2)} · Nasal index{" "}
                      {clinical.ratios.nasalIndex.toFixed(0)}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Willis A{" "}
                      {clinical.ratios.willisCanthusToCommissureMm.toFixed(1)}{" "}
                      · B {clinical.ratios.willisSnToChinMm.toFixed(1)} · Δ{" "}
                      {clinical.ratios.willisDeltaMm.toFixed(1)} mm
                      {clinical.upperThirdMm != null &&
                        clinical.middleThirdMm != null &&
                        ` · Thirds ${clinical.upperThirdMm.toFixed(0)}/${clinical.middleThirdMm.toFixed(0)}/${clinical.lowerThirdMm.toFixed(0)} mm`}
                    </p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Arnett soft-tissue refs
                  </p>
                  {clinical.arnett.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-md border border-border/60 px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-medium text-foreground">
                          {item.label}
                        </p>
                        <p className={cn("text-[10px] font-medium", arnettTone(item.status))}>
                          {item.measuredMm != null
                            ? `${item.measuredMm.toFixed(1)} mm`
                            : "—"}{" "}
                          <span className="text-muted-foreground">
                            (μ {item.meanMm}±{item.sdMm})
                          </span>
                        </p>
                      </div>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {item.note}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Measurements combine Chapter 5 facial analysis for dermal fillers with
          Arnett soft-tissue references. Illustrative planning aids only — not
          diagnoses or guaranteed outcomes.
        </p>
      </div>
    </Panel>
  );
}
