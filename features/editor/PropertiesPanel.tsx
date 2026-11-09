"use client";

import { Sparkles } from "lucide-react";

import type { FillerMeshParams } from "@/features/procedures/fillers/types";
import { FILLER_VOLUME_RANGES } from "@/features/procedures/recommendations/procedure-recommendations";
import { cn } from "@/lib/cn";
import { BOTOX_METADATA, useBotoxStore } from "@/store/botox-store";
import { getFillerVolumeMl, useFillersStore } from "@/store/fillers-store";
import { useThreadLiftStore } from "@/store/threadlift-store";
import { useWorkspaceStore } from "@/store/workspace-store";

import { Panel } from "./components/Panel";

const BLEND_MODES = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "soft-light"
] as const;

const FILLER_PARAM_LABELS: Array<{
  key: keyof FillerMeshParams;
  label: string;
}> = [
  { key: "projection", label: "Projection" },
  { key: "width", label: "Width" },
  { key: "softness", label: "Softness" },
  { key: "naturalness", label: "Naturalness" },
  { key: "blendRadius", label: "Blend Radius" },
  { key: "symmetry", label: "Symmetry" },
  { key: "intensity", label: "Intensity" }
];

function RangeControl({
  id,
  label,
  value,
  onChange,
  suffix = "%"
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label
          htmlFor={id}
          className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
        >
          {label}
        </label>
        <span className="text-xs text-muted-foreground">
          {value}
          {suffix}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-border accent-primary"
      />
    </div>
  );
}

export function PropertiesPanel() {
  const layers = useWorkspaceStore((state) => state.layers);
  const selectedLayerId = useWorkspaceStore((state) => state.selectedLayerId);
  const setLayerOpacity = useWorkspaceStore((state) => state.setLayerOpacity);
  const fillers = useFillersStore((state) => state.fillers);
  const setFillerAmount = useFillersStore((state) => state.setFillerAmount);
  const setFillerParam = useFillersStore((state) => state.setFillerParam);
  const setFillerVolumeMl = useFillersStore((state) => state.setFillerVolumeMl);
  const applyFillerRecommendation = useFillersStore(
    (state) => state.applyFillerRecommendation
  );
  const removeFiller = useFillersStore((state) => state.removeFiller);
  const threads = useThreadLiftStore((state) => state.threads);
  const updateThreadStrength = useThreadLiftStore(
    (state) => state.updateThreadStrength
  );
  const updateThreadElasticity = useThreadLiftStore(
    (state) => state.updateThreadElasticity
  );
  const removeThread = useThreadLiftStore((state) => state.removeThread);
  const botoxProcedures = useBotoxStore((state) => state.procedures);
  const setBotoxIntensity = useBotoxStore((state) => state.setBotoxIntensity);
  const setBotoxUnits = useBotoxStore((state) => state.setBotoxUnits);
  const removeBotox = useBotoxStore((state) => state.removeBotox);

  const selectedLayer = layers.find((layer) => layer.id === selectedLayerId);
  const selectedFiller = fillers.find(
    (filler) => filler.id === selectedLayer?.procedureId
  );
  const selectedThread = threads.find(
    (thread) => thread.id === selectedLayer?.procedureId
  );
  const selectedBotox = botoxProcedures.find(
    (item) => item.id === selectedLayer?.procedureId
  );

  const volumeRange = selectedFiller
    ? FILLER_VOLUME_RANGES[selectedFiller.regionId]
    : null;
  const displayVolumeMl = selectedFiller ? getFillerVolumeMl(selectedFiller) : 0;

  return (
    <Panel title="Properties" className="border-0">
      {selectedLayer ? (
        <div className="space-y-4 p-3">
          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Layer
            </label>
            <p className="mt-1 text-sm font-medium">{selectedLayer.name}</p>
            <p className="mt-0.5 text-xs capitalize text-muted-foreground">
              {selectedLayer.type}
            </p>
          </div>

          {selectedFiller && volumeRange && (
            <>
              <div
                className={cn(
                  "rounded-md border p-3",
                  selectedFiller.recommendation?.needed === false
                    ? "border-amber-500/30 bg-amber-500/5"
                    : "border-primary/25 bg-primary/5"
                )}
              >
                <div className="mb-2 flex items-center gap-2">
                  <Sparkles
                    className={cn(
                      "h-3.5 w-3.5",
                      selectedFiller.recommendation?.needed === false
                        ? "text-amber-400"
                        : "text-primary"
                    )}
                  />
                  <span className="text-xs font-medium text-foreground">
                    AI Consultation Recommendation
                  </span>
                </div>
                {selectedFiller.recommendation?.needed === false ? (
                  <p className="text-sm font-semibold text-amber-300">
                    Procedure not indicated
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-primary">
                    {displayVolumeMl} mL suggested
                  </p>
                )}
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {selectedFiller.recommendation?.needed === false
                    ? "Based on current facial proportions, filler is not recommended for this region in this consultation view."
                    : `Safe planning range: ${volumeRange.minMl}–${volumeRange.maxMl} mL for this region.`}
                </p>
                {selectedFiller.recommendation?.rationale.map((line) => (
                  <p
                    key={line}
                    className="mt-2 text-[11px] leading-relaxed text-muted-foreground"
                  >
                    {line}
                  </p>
                ))}
                <button
                  type="button"
                  onClick={() => applyFillerRecommendation(selectedFiller.id)}
                  className="mt-3 w-full rounded-md border border-primary/30 bg-panel px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                >
                  Re-apply auto recommendation
                </button>
              </div>

              {selectedFiller.recommendation?.needed !== false && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="filler-volume-ml"
                      className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                    >
                      Filler Volume (mL)
                    </label>
                    <span className="text-xs font-medium text-foreground">
                      {displayVolumeMl} mL
                    </span>
                  </div>
                  <input
                    id="filler-volume-ml"
                    type="range"
                    min={volumeRange.minMl * 10}
                    max={volumeRange.maxMl * 10}
                    step={1}
                    value={Math.round(displayVolumeMl * 10)}
                    onChange={(event) =>
                      setFillerVolumeMl(
                        selectedFiller.id,
                        Number(event.target.value) / 10
                      )
                    }
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-border accent-primary"
                  />
                </div>
              )}

              {selectedFiller.recommendation?.needed !== false && (
                <RangeControl
                  id="filler-amount"
                  label="Visual Simulation Intensity"
                  value={selectedFiller.amount}
                  onChange={(value) => setFillerAmount(selectedFiller.id, value)}
                />
              )}

              {selectedFiller.recommendation?.needed !== false &&
                FILLER_PARAM_LABELS.map(({ key, label }) => (
                  <RangeControl
                    key={key}
                    id={`filler-${key}`}
                    label={label}
                    value={selectedFiller.params[key]}
                    onChange={(value) =>
                      setFillerParam(selectedFiller.id, key, value)
                    }
                  />
                ))}

              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {selectedFiller.recommendation?.needed === false
                  ? "No visual simulation is applied when a procedure is not indicated. You may still explore other regions."
                  : "Adjust mL or intensity to preview mesh deformation in 3D and warped preview in 2D."}
              </p>
            </>
          )}

          {selectedThread && (
            <div className="space-y-3">
              <RangeControl
                id="thread-strength"
                label="Lift Tension Strength"
                value={selectedThread.vector.strength}
                onChange={(value) =>
                  updateThreadStrength(selectedThread.id, value)
                }
              />
              <RangeControl
                id="thread-elasticity"
                label="Tissue Grip Elasticity"
                value={selectedThread.vector.elasticity}
                onChange={(value) =>
                  updateThreadElasticity(selectedThread.id, value)
                }
              />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Anchored suspension vector — pulls lower soft tissue upward toward deep temporal / pre-auricular fascia.
              </p>
            </div>
          )}

          {selectedBotox && (
            <>
              <div className="rounded-md border border-cyan-500/25 bg-cyan-500/5 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-cyan-300">
                    Target Muscle
                  </span>
                  <span className="font-mono text-xs font-semibold text-cyan-200">
                    {selectedBotox.muscle}
                  </span>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="botox-units"
                    className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                  >
                    Dosage (Units)
                  </label>
                  <span className="font-mono text-xs font-semibold text-primary">
                    {selectedBotox.units} U
                  </span>
                </div>
                <input
                  id="botox-units"
                  type="range"
                  min={BOTOX_METADATA[selectedBotox.regionId]?.unitRange[0] ?? 4}
                  max={BOTOX_METADATA[selectedBotox.regionId]?.unitRange[1] ?? 30}
                  step={1}
                  value={selectedBotox.units}
                  onChange={(event) =>
                    setBotoxUnits(selectedBotox.id, Number(event.target.value))
                  }
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-border accent-primary"
                />
              </div>

              <RangeControl
                id="botox-intensity"
                label="Relaxation Intensity"
                value={selectedBotox.intensity}
                onChange={(value) =>
                  setBotoxIntensity(selectedBotox.id, value)
                }
              />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Targeted neuromodulator relaxation — reduces hyperdynamic rhytids while preserving natural expression.
              </p>
            </>
          )}

          <RangeControl
            id="layer-opacity"
            label="Opacity"
            value={selectedLayer.opacity}
            onChange={(value) => setLayerOpacity(selectedLayer.id, value)}
          />

          <div>
            <label
              htmlFor="blend-mode"
              className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
            >
              Blend Mode
            </label>
            <select
              id="blend-mode"
              defaultValue={selectedLayer.blendMode}
              disabled={selectedLayer.locked}
              className="mt-1.5 w-full rounded-md border border-border bg-panel-elevated px-2 py-1.5 text-xs text-foreground outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              {BLEND_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </div>

          {selectedFiller && (
            <button
              type="button"
              onClick={() => removeFiller(selectedFiller.id)}
              className="w-full rounded-md border border-red-500/30 px-3 py-2 text-xs text-red-300 transition-colors hover:bg-red-500/10"
            >
              Remove filler layer
            </button>
          )}

          {selectedThread && (
            <button
              type="button"
              onClick={() => removeThread(selectedThread.id)}
              className="w-full rounded-md border border-red-500/30 px-3 py-2 text-xs text-red-300 transition-colors hover:bg-red-500/10"
            >
              Remove thread lift layer
            </button>
          )}

          {selectedBotox && (
            <button
              type="button"
              onClick={() => removeBotox(selectedBotox.id)}
              className="w-full rounded-md border border-red-500/30 px-3 py-2 text-xs text-red-300 transition-colors hover:bg-red-500/10"
            >
              Remove botox layer
            </button>
          )}
        </div>
      ) : (
        <div className="flex h-full items-center justify-center p-6">
          <p className="text-center text-xs text-muted-foreground">
            Select a procedure layer to view recommendations and adjust
            parameters.
          </p>
        </div>
      )}
    </Panel>
  );
}
