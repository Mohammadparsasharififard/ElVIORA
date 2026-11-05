/**
 * Dual-write debug logs: ingest server + Next API (file-backed).
 * Keep payloads small — no mesh buffers, images, or secrets.
 */
export function agentDebugLog(opts: {
  hypothesisId: string;
  location: string;
  message: string;
  data?: Record<string, unknown>;
  runId?: string;
}): void {
  const payload = {
    sessionId: "f1109f",
    runId: opts.runId ?? "pre-fix",
    hypothesisId: opts.hypothesisId,
    location: opts.location,
    message: opts.message,
    data: opts.data ?? {},
    timestamp: Date.now()
  };
  const body = JSON.stringify(payload);

  // #region agent log
  try {
    console.info("[elviora-debug]", payload.location, payload.message, payload.data);
  } catch {
    // ignore
  }

  fetch("http://127.0.0.1:7492/ingest/34b8cd9e-dc94-4b3e-8fcc-631c448659ac", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": "f1109f"
    },
    body
  }).catch(() => {});

  // Prefer sendBeacon so logs survive navigation / hung fetch queues.
  try {
    if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon(
        "http://127.0.0.1:7492/ingest/34b8cd9e-dc94-4b3e-8fcc-631c448659ac",
        blob
      );
      navigator.sendBeacon("/api/debug-session-log", blob);
    }
  } catch {
    // ignore
  }

  fetch("/api/debug-session-log", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body
  }).catch(() => {});

  // Browser-side ring buffer so we can recover evidence if the API is down.
  try {
    if (typeof window !== "undefined") {
      const key = "__elviora_debug_f1109f";
      const prev = window.sessionStorage.getItem(key);
      const lines = prev ? prev.split("\n").filter(Boolean) : [];
      lines.push(body);
      while (lines.length > 200) lines.shift();
      window.sessionStorage.setItem(key, lines.join("\n"));
    }
  } catch {
    // ignore
  }
  // #endregion
}
