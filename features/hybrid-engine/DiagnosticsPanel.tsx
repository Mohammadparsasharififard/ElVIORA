"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, X } from "lucide-react";

import { Panel } from "@/features/editor/components/Panel";
import { useReconstructionHealth } from "@/features/hybrid-engine/hooks/useReconstructionHealth";
import { PORTRAIT_VIEWS } from "@/features/upload/types";
import { cn } from "@/lib/cn";
import { useAnalysisStore } from "@/store/analysis-store";
import { useHybridStore } from "@/store/hybrid-store";
import { useUploadStore } from "@/store/upload-store";
import { useWorkspaceStore } from "@/store/workspace-store";

type CheckLevel = "ok" | "warn" | "fail" | "info";

type DiagnosticCheck = {
  id: string;
  section: "Engine" | "Capture" | "Reconstruction" | "Viewport";
  title: string;
  detail: string;
  level: CheckLevel;
};

function missingFiles(filesPresent: Record<string, boolean>): string[] {
  return Object.entries(filesPresent)
    .filter(([, present]) => !present)
    .map(([name]) => name);
}

function buildChecks(input: {
  health: ReturnType<typeof useReconstructionHealth>;
  portrait: boolean;
  orbitVideo: boolean;
  capturedCount: number;
  frontFace: boolean;
  stage: string | null;
  progress: number | null;
  warning: string | null;
  source: string | null;
  vertexCount: number | null;
  meshPresent: boolean;
  webglOk: boolean | null;
  orbitYawBuckets: number[];
  orbitEarCoverage: boolean;
  orbitCaptureMode: "facial" | "full360";
  landmarkErrorPx: number | null;
  coverageDeg: number | null;
  viewReports: Array<{ label: string; yawDeg: number; errorPx: number }> | null;
}): DiagnosticCheck[] {
  const {
    health,
    portrait,
    orbitVideo,
    capturedCount,
    frontFace,
    stage,
    progress,
    warning,
    source,
    vertexCount,
    meshPresent,
    webglOk,
    orbitYawBuckets,
    orbitEarCoverage,
    orbitCaptureMode,
    landmarkErrorPx,
    coverageDeg,
    viewReports
  } = input;

  const missing = missingFiles(health.filesPresent);
  const reasonsText =
    health.reasons.length > 0 ? health.reasons.slice(0, 4).join(", ") : null;

  const checks: DiagnosticCheck[] = [
    {
      id: "api-configured",
      section: "Engine",
      title: "API configured",
      detail: health.loading
        ? "Checking…"
        : health.configured
          ? "Reconstruction API URL is set"
          : "Reconstruction API is not configured",
      level: health.loading ? "info" : health.configured ? "ok" : "fail"
    },
    {
      id: "api-reachable",
      section: "Engine",
      title: "API reachable",
      detail: health.loading
        ? "Checking…"
        : health.healthy
          ? "Health endpoint responded OK"
          : reasonsText || "Cannot reach reconstruction service (:8001)",
      level: health.loading ? "info" : health.healthy ? "ok" : "fail"
    },
    {
      id: "recon-ready",
      section: "Engine",
      title: "Reconstruction ready",
      detail: health.loading
        ? "Checking…"
        : health.reconstructionReady
          ? "DECA + landmarks ready for a real fit"
          : reasonsText || "Engine not ready for face fit",
      level: health.loading
        ? "info"
        : health.reconstructionReady
          ? "ok"
          : "fail"
    },
    {
      id: "deca",
      section: "Engine",
      title: "DECA",
      detail: health.loading
        ? "Checking…"
        : health.decaAvailable
          ? missing.length
            ? `Available · missing optional: ${missing.join(", ")}`
            : "DECA available"
          : reasonsText || "DECA unavailable — fits will fail or placeholder",
      level: health.loading
        ? "info"
        : health.decaAvailable
          ? missing.length
            ? "warn"
            : "ok"
          : "fail"
    },
    {
      id: "landmarks",
      section: "Engine",
      title: "Landmarks (server)",
      detail: health.loading
        ? "Checking…"
        : health.landmarkOk === null
          ? "Landmark status not reported"
          : health.landmarkOk
            ? `OK${health.landmarkBackend ? ` · ${health.landmarkBackend}` : ""}`
            : health.landmarkError || "Landmark backend failed",
      level: health.loading
        ? "info"
        : health.landmarkOk === null
          ? "warn"
          : health.landmarkOk
            ? "ok"
            : "fail"
    },
    {
      id: "cuda-hq",
      section: "Engine",
      title: "CUDA / HQ",
      detail: health.loading
        ? "Checking…"
        : [
            health.cudaAvailable ? "CUDA on" : "CUDA off",
            health.hqPipelineAvailable
              ? "HQ photogrammetry on — Full 360 can build a complete cranium"
              : "HQ off — Full 360 widens FLAME sides only (not a photographic occiput)"
          ].join(" · "),
      // HQ is optional; CUDA alone is enough for the normal multi-view fit.
      level: health.loading
        ? "info"
        : health.cudaAvailable
          ? "ok"
          : "info"
    },
    {
      id: "portrait",
      section: "Capture",
      title: "Portrait uploaded",
      detail: portrait ? "Front portrait present" : "No portrait yet — upload or capture",
      level: portrait ? "ok" : "fail"
    },
    {
      id: "coverage",
      section: "Capture",
      title: "Capture coverage",
      detail: orbitVideo
        ? "Orbit video ready"
        : capturedCount >= 3
          ? `${capturedCount}/3 still views`
          : `${capturedCount}/3 still views · record orbit or add left/right`,
      level: orbitVideo || capturedCount >= 3 ? "ok" : capturedCount > 0 ? "warn" : "fail"
    },
    {
      id: "face-front",
      section: "Capture",
      title: "Face detected (front)",
      detail: !portrait
        ? "Waiting for portrait"
        : frontFace
          ? "Front landmarks available"
          : "No front face landmarks yet",
      level: !portrait ? "info" : frontFace ? "ok" : "warn"
    },
    {
      id: "yaw-buckets",
      section: "Capture",
      title: "Yaw buckets (orbit)",
      detail: !orbitVideo
        ? "No orbit video yet"
        : orbitYawBuckets.length === 0
          ? "Orbit recorded · live yaw sampling unavailable"
          : `${orbitYawBuckets.length}/7 buckets · ${orbitYawBuckets
              .map((b) => `${b > 0 ? "+" : ""}${b}°`)
              .join(", ")}`,
      level: !orbitVideo
        ? "info"
        : orbitYawBuckets.length >= 5
          ? "ok"
          : orbitYawBuckets.length >= 3
            ? "warn"
            : "info"
    },
    {
      id: "ear-temple",
      section: "Capture",
      title: "Ear / temple coverage",
      detail: !orbitVideo
        ? "Record a wider orbit (~±70°) for ears and temples"
        : orbitEarCoverage
          ? "Wide left and right turns detected"
          : "Widen the turn until ear wedges fill on the guide",
      level: !orbitVideo ? "info" : orbitEarCoverage ? "ok" : "warn"
    },
    {
      id: "capture-mode",
      section: "Capture",
      title: "Capture mode",
      detail:
        orbitCaptureMode === "full360"
          ? health.hqPipelineAvailable
            ? "Full 360 / HQ — photogrammetry can cover the complete cranium"
            : "Full 360 selected — HQ unavailable, so fit uses wider FLAME sides (facial head, not photographic occiput)"
          : "Facial head (face → ears → neck). Use Full 360 / HQ for true rear coverage when hardware allows.",
      level:
        orbitCaptureMode === "full360" && health.hqPipelineAvailable
          ? "ok"
          : "info"
    }
  ];

  const stageFailed = stage === "failed";
  const inFlight =
    progress !== null ||
    (stage !== null &&
      stage !== "failed" &&
      stage !== "done" &&
      stage !== "preview_fallback");

  checks.push({
    id: "job-stage",
    section: "Reconstruction",
    title: "Job stage",
    detail: stageFailed
      ? `Failed${warning ? ` · ${warning}` : ""}`
      : stage
        ? `${stage}${progress !== null ? ` · ${Math.round(progress * 100)}%` : ""}`
        : meshPresent
          ? "Idle · mesh already applied"
          : "No job running",
    level: stageFailed ? "fail" : inFlight ? "info" : "ok"
  });

  checks.push({
    id: "warning",
    section: "Reconstruction",
    title: "Last warning / error",
    detail: warning || "None",
    level: stageFailed
      ? "fail"
      : warning
        ? "warn"
        : "ok"
  });

  checks.push({
    id: "mesh-source",
    section: "Reconstruction",
    title: "Mesh source",
    detail: source ?? "none",
    level:
      source === "flame_multiview" || source === "photogrammetry"
        ? "ok"
        : source === "flame_preview"
          ? "warn"
          : source === "procedural"
            ? "fail"
            : inFlight
              ? "info"
              : "fail"
  });

  checks.push({
    id: "verts",
    section: "Reconstruction",
    title: "Vertex count",
    detail:
      vertexCount !== null && vertexCount > 0
        ? `${vertexCount.toLocaleString()} verts`
        : "No mesh vertices",
    level:
      vertexCount !== null && vertexCount > 0
        ? "ok"
        : inFlight
          ? "info"
          : "fail"
  });

  checks.push({
    id: "landmark-error",
    section: "Reconstruction",
    title: "Landmark fit error",
    detail:
      landmarkErrorPx == null
        ? viewReports && viewReports.length > 0
          ? `Per-view · ${viewReports
              .slice(0, 4)
              .map((v) => `${v.label || `${v.yawDeg.toFixed(0)}°`}: ${v.errorPx.toFixed(1)}px`)
              .join(" · ")}`
          : "Not reported yet"
        : landmarkErrorPx <= 4
          ? `${landmarkErrorPx.toFixed(1)} px mean (tight)`
          : landmarkErrorPx <= 8
            ? `${landmarkErrorPx.toFixed(1)} px mean`
            : `${landmarkErrorPx.toFixed(1)} px mean (loose — re-record orbit)`,
    level:
      landmarkErrorPx == null
        ? "info"
        : landmarkErrorPx <= 4
          ? "ok"
          : landmarkErrorPx <= 8
            ? "warn"
            : "fail"
  });

  checks.push({
    id: "angular-coverage",
    section: "Reconstruction",
    title: "Angular coverage (fit)",
    detail:
      coverageDeg == null
        ? "Not reported yet"
        : coverageDeg >= 100
          ? `${coverageDeg.toFixed(0)}° span (ears/temples likely constrained)`
          : coverageDeg >= 70
            ? `${coverageDeg.toFixed(0)}° span`
            : `${coverageDeg.toFixed(0)}° span — turn further left/right next capture`,
    level:
      coverageDeg == null
        ? "info"
        : coverageDeg >= 100
          ? "ok"
          : coverageDeg >= 70
            ? "warn"
            : "fail"
  });

  const storeMismatch =
    vertexCount !== null && vertexCount > 0 && !meshPresent;

  checks.push({
    id: "mesh-store",
    section: "Viewport",
    title: "Mesh in store",
    detail: storeMismatch
      ? `Vertex count is ${vertexCount?.toLocaleString()} but reconstructedMesh is null`
      : meshPresent
        ? "reconstructedMesh is set"
        : "No mesh in store",
    level: storeMismatch ? "fail" : meshPresent ? "ok" : inFlight ? "info" : "warn"
  });

  checks.push({
    id: "webgl",
    section: "Viewport",
    title: "WebGL viewport",
    detail:
      webglOk === null
        ? "3D viewport not mounted (open 3D Planning)"
        : webglOk
          ? "Three.js scene initialized"
          : "WebGL / Three.js init failed",
    level: webglOk === null ? "info" : webglOk ? "ok" : "fail"
  });

  return checks;
}

function LevelDot({ level }: { level: CheckLevel }) {
  return (
    <span
      className={cn(
        "mt-0.5 h-2 w-2 shrink-0 rounded-full",
        level === "ok" && "bg-emerald-400",
        level === "warn" && "bg-amber-400",
        level === "fail" && "bg-red-400",
        level === "info" && "bg-sky-400/80"
      )}
      aria-hidden
    />
  );
}

export function DiagnosticsPanel() {
  const health = useReconstructionHealth();
  const portrait = useUploadStore((state) => state.portrait);
  const orbitVideo = useUploadStore((state) => state.orbitVideo);
  const captureSet = useUploadStore((state) => state.captureSet);
  const faceByView = useAnalysisStore((state) => state.faceByView);
  const reconstructedMesh = useHybridStore((state) => state.reconstructedMesh);
  const reconstructionSource = useHybridStore(
    (state) => state.reconstructionSource
  );
  const reconstructionVertexCount = useHybridStore(
    (state) => state.reconstructionVertexCount
  );
  const reconstructionWarning = useHybridStore(
    (state) => state.reconstructionWarning
  );
  const reconstructionProgress = useHybridStore(
    (state) => state.reconstructionProgress
  );
  const reconstructionStage = useHybridStore(
    (state) => state.reconstructionStage
  );
  const orbitCaptureQuality = useUploadStore((state) => state.orbitCaptureQuality);
  const orbitCaptureMode = useUploadStore((state) => state.orbitCaptureMode);
  const reconstructionQuality = useHybridStore(
    (state) => state.reconstructionQuality
  );
  const webglOk = useHybridStore((state) => state.webglOk);
  const setRightPanelTab = useWorkspaceStore((state) => state.setRightPanelTab);

  const capturedCount = PORTRAIT_VIEWS.filter((view) => captureSet[view]).length;
  const frontFace = Boolean(faceByView.front?.landmarks?.length);
  const orbitYawBuckets = orbitCaptureQuality?.filledYawBuckets ?? [];
  const orbitEarCoverage = Boolean(
    orbitCaptureQuality?.coverage.leftEar &&
      orbitCaptureQuality?.coverage.rightEar
  );

  const checks = useMemo(
    () =>
      buildChecks({
        health,
        portrait: Boolean(portrait),
        orbitVideo: Boolean(orbitVideo),
        capturedCount,
        frontFace,
        stage: reconstructionStage,
        progress: reconstructionProgress,
        warning: reconstructionWarning,
        source: reconstructionSource,
        vertexCount: reconstructionVertexCount,
        meshPresent: Boolean(reconstructedMesh),
        webglOk,
        orbitYawBuckets,
        orbitEarCoverage,
        orbitCaptureMode,
        landmarkErrorPx: reconstructionQuality?.landmarkErrorPx ?? null,
        coverageDeg: reconstructionQuality?.coverageDeg ?? null,
        viewReports: reconstructionQuality?.views ?? null
      }),
    [
      health,
      portrait,
      orbitVideo,
      capturedCount,
      frontFace,
      reconstructionStage,
      reconstructionProgress,
      reconstructionWarning,
      reconstructionSource,
      reconstructionVertexCount,
      reconstructedMesh,
      webglOk,
      orbitYawBuckets,
      orbitEarCoverage,
      orbitCaptureMode,
      reconstructionQuality
    ]
  );

  const failCount = checks.filter((check) => check.level === "fail").length;
  const warnCount = checks.filter((check) => check.level === "warn").length;
  const issueCount = failCount + warnCount;

  const autoOpenKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (health.loading) {
      return;
    }
    const critical =
      reconstructionStage === "failed" ||
      !health.healthy ||
      !health.reconstructionReady;
    if (!critical) {
      autoOpenKeyRef.current = null;
      return;
    }
    const key = [
      reconstructionStage ?? "",
      health.healthy ? "1" : "0",
      health.reconstructionReady ? "1" : "0",
      reconstructionWarning ?? ""
    ].join("|");
    if (autoOpenKeyRef.current === key) {
      return;
    }
    autoOpenKeyRef.current = key;
    setRightPanelTab("diagnostics");
  }, [
    health.loading,
    health.healthy,
    health.reconstructionReady,
    reconstructionStage,
    reconstructionWarning,
    setRightPanelTab
  ]);

  const [copied, setCopied] = useState(false);
  const copyFailed = async () => {
    const lines = checks
      .filter((check) => check.level === "fail" || check.level === "warn")
      .map(
        (check) =>
          `[${check.level.toUpperCase()}] ${check.section} · ${check.title}: ${check.detail}`
      );
    const text =
      lines.length > 0
        ? lines.join("\n")
        : "No FAIL/WARN diagnostics — all checks OK or informational.";
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const sections: Array<DiagnosticCheck["section"]> = [
    "Engine",
    "Capture",
    "Reconstruction",
    "Viewport"
  ];

  return (
    <Panel title="Diagnostics" className="border-0">
      <div className="space-y-3 p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p
              className={cn(
                "text-xs font-medium",
                failCount > 0
                  ? "text-red-300"
                  : warnCount > 0
                    ? "text-amber-200"
                    : "text-emerald-300"
              )}
            >
              {issueCount === 0
                ? "All systems ready"
                : `${issueCount} issue${issueCount === 1 ? "" : "s"} (${failCount} fail · ${warnCount} warn)`}
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Live checklist of what blocks 3D reconstruction
            </p>
          </div>
          <button
            type="button"
            onClick={() => void copyFailed()}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-border/70 px-2 py-1 text-[10px] text-muted-foreground hover:bg-panel-elevated hover:text-foreground"
            title="Copy FAIL and WARN rows"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            Copy
          </button>
        </div>

        {sections.map((section) => {
          const rows = checks.filter((check) => check.section === section);
          return (
            <div key={section}>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {section}
              </p>
              <ul className="space-y-1.5">
                {rows.map((check) => (
                  <li
                    key={check.id}
                    className="flex gap-2 rounded-md border border-border/50 bg-panel-elevated/40 px-2 py-1.5"
                  >
                    <LevelDot level={check.level} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[11px] font-medium text-foreground">
                          {check.title}
                        </p>
                        <span
                          className={cn(
                            "shrink-0 text-[9px] font-semibold uppercase",
                            check.level === "ok" && "text-emerald-400/90",
                            check.level === "warn" && "text-amber-300",
                            check.level === "fail" && "text-red-300",
                            check.level === "info" && "text-sky-300/90"
                          )}
                        >
                          {check.level}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-[10px] leading-relaxed text-muted-foreground">
                        {check.detail}
                      </p>
                    </div>
                    {check.level === "fail" && (
                      <X
                        className="mt-0.5 h-3 w-3 shrink-0 text-red-400/80"
                        aria-hidden
                      />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
