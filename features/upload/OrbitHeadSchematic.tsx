"use client";

import { cn } from "@/lib/cn";

export type OrbitCoverage = {
  left: boolean;
  front: boolean;
  right: boolean;
  /** Wide left turn (~+55°+) for ear / temple constraint. */
  leftEar: boolean;
  /** Wide right turn (~−55°+) for ear / temple constraint. */
  rightEar: boolean;
};

interface OrbitHeadSchematicProps {
  coverage: OrbitCoverage;
  yawDeg?: number | null;
  activeHint?: string | null;
  className?: string;
  /** Diagram only — for corner overlays on the capture preview. */
  compact?: boolean;
}

/** Polar wedge path; 0° = bottom (facing camera), positive clockwise toward subject right (diagram right). */
function wedgePath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x = (r: number, deg: number) => cx + r * Math.cos(toRad(deg));
  const y = (r: number, deg: number) => cy + r * Math.sin(toRad(deg));
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return [
    `M ${x(rInner, startDeg)} ${y(rInner, startDeg)}`,
    `L ${x(rOuter, startDeg)} ${y(rOuter, startDeg)}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${x(rOuter, endDeg)} ${y(rOuter, endDeg)}`,
    `L ${x(rInner, endDeg)} ${y(rInner, endDeg)}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${x(rInner, startDeg)} ${y(rInner, startDeg)}`,
    "Z"
  ].join(" ");
}

function RegionWedge({
  covered,
  startDeg,
  endDeg,
  label,
  labelX,
  labelY,
  rInner = 22,
  rOuter = 58
}: {
  covered: boolean;
  startDeg: number;
  endDeg: number;
  label: string;
  labelX: number;
  labelY: number;
  rInner?: number;
  rOuter?: number;
}) {
  return (
    <g>
      <path
        d={wedgePath(80, 78, rInner, rOuter, startDeg, endDeg)}
        className={cn(
          "transition-colors duration-300",
          covered
            ? "fill-emerald-400/55 stroke-emerald-300/80"
            : "fill-white/5 stroke-white/25"
        )}
        strokeWidth={1.25}
      />
      <text
        x={labelX}
        y={labelY}
        textAnchor="middle"
        fontSize={8}
        fontWeight={500}
        className={covered ? "fill-emerald-100" : "fill-white/45"}
      >
        {label}
      </text>
    </g>
  );
}

/**
 * Top-down head coverage guide for orbit capture.
 * Bottom of the diagram = facing the camera; left/right are the subject's cheeks.
 */
export function OrbitHeadSchematic({
  coverage,
  yawDeg = null,
  activeHint = null,
  className,
  compact = false
}: OrbitHeadSchematicProps) {
  // Server convention: +yaw = subject left → needle toward diagram left (−angle).
  const needleAngle = Math.max(-85, Math.min(85, -(yawDeg ?? 0)));
  const needleRad = ((needleAngle - 90) * Math.PI) / 180;
  const nx = 80 + 48 * Math.cos(needleRad);
  const ny = 78 + 48 * Math.sin(needleRad);
  const filledCount =
    Number(coverage.left) +
    Number(coverage.front) +
    Number(coverage.right) +
    Number(coverage.leftEar) +
    Number(coverage.rightEar);

  return (
    <div
      className={cn(
        compact
          ? "rounded-lg p-1"
          : "rounded-xl border border-border/70 bg-panel-elevated/80 p-3",
        className
      )}
    >
      <div className={cn("flex items-start gap-3", compact && "gap-0")}>
        <svg
          viewBox="0 0 160 160"
          className={cn("shrink-0", compact ? "h-24 w-24" : "h-36 w-36")}
          role="img"
          aria-label={`Head coverage: ${filledCount} of 5 regions filled`}
        >
          <circle
            cx="80"
            cy="78"
            r="62"
            className="fill-black/20 stroke-white/10"
            strokeWidth={1}
          />

          <RegionWedge
            covered={coverage.leftEar}
            startDeg={240}
            endDeg={300}
            label="Ear"
            labelX={28}
            labelY={58}
            rInner={48}
            rOuter={62}
          />
          <RegionWedge
            covered={coverage.left}
            startDeg={200}
            endDeg={255}
            label="L"
            labelX={40}
            labelY={88}
          />
          <RegionWedge
            covered={coverage.front}
            startDeg={-45}
            endDeg={45}
            label="Front"
            labelX={80}
            labelY={132}
          />
          <RegionWedge
            covered={coverage.right}
            startDeg={105}
            endDeg={160}
            label="R"
            labelX={120}
            labelY={88}
          />
          <RegionWedge
            covered={coverage.rightEar}
            startDeg={60}
            endDeg={120}
            label="Ear"
            labelX={132}
            labelY={58}
            rInner={48}
            rOuter={62}
          />

          <ellipse
            cx="80"
            cy="72"
            rx="28"
            ry="32"
            className="fill-white/10 stroke-white/35"
            strokeWidth={1.5}
          />
          <path
            d="M 80 88 L 74 102 L 86 102 Z"
            className="fill-white/40 stroke-white/50"
            strokeWidth={0.75}
          />
          <ellipse
            cx="50"
            cy="72"
            rx="5"
            ry="9"
            className={cn(
              "stroke-white/30",
              coverage.leftEar ? "fill-emerald-300/50" : "fill-white/15"
            )}
            strokeWidth={0.75}
          />
          <ellipse
            cx="110"
            cy="72"
            rx="5"
            ry="9"
            className={cn(
              "stroke-white/30",
              coverage.rightEar ? "fill-emerald-300/50" : "fill-white/15"
            )}
            strokeWidth={0.75}
          />

          <text
            x="80"
            y="152"
            textAnchor="middle"
            fontSize={8}
            className="fill-white/40"
          >
            camera
          </text>

          {yawDeg !== null && Number.isFinite(yawDeg) && (
            <g>
              <line
                x1="80"
                y1="78"
                x2={nx}
                y2={ny}
                className="stroke-amber-300"
                strokeWidth={2}
                strokeLinecap="round"
              />
              <circle cx="80" cy="78" r="3" className="fill-amber-300" />
            </g>
          )}
        </svg>

        {!compact && (
          <div className="min-w-0 flex-1 pt-1">
            <p className="text-[11px] font-medium text-foreground">
              Coverage guide
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
              Turn past the cheeks until ear wedges fill — temples and ears
              tighten the 3D fit. Live fill is a guide; the full video is
              analyzed after recording.
            </p>
            {activeHint && (
              <p className="mt-2 text-[11px] text-primary">{activeHint}</p>
            )}
            <p className="mt-2 text-[10px] text-muted-foreground">
              {filledCount}/5 regions ·{" "}
              {yawDeg !== null && Number.isFinite(yawDeg)
                ? `yaw ${yawDeg.toFixed(0)}°`
                : "yaw —"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
