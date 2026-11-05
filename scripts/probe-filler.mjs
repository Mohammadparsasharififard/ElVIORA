/**
 * Runtime probe: FLAME region masks + FillerEngine-style amplitude math.
 * Writes NDJSON to debug-f1109f.log (no browser required).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOG = path.join(ROOT, "debug-f1109f.log");

function log(hypothesisId, location, message, data) {
  const line = JSON.stringify({
    sessionId: "f1109f",
    runId: "probe-filler",
    hypothesisId,
    location,
    message,
    data,
    timestamp: Date.now()
  });
  fs.appendFileSync(LOG, line + "\n", "utf8");
  console.log(message, JSON.stringify(data));
}

function decodeB64F32(b64) {
  const buf = Buffer.from(b64, "base64");
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}
function decodeB64U32(b64) {
  const buf = Buffer.from(b64, "base64");
  return new Uint32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}

const ALIASES = {
  lip: ["lip"],
  chin: ["chin"],
  nose: ["nose"],
  temple: ["temple-left", "temple-right"],
  cheek: ["malar-left", "malar-right"],
  jaw: ["jawline-left", "jawline-right"],
  "tear-trough": ["tear-trough"]
};

async function main() {
  const res = await fetch("http://127.0.0.1:3000/api/reconstruct/regions");
  if (!res.ok) throw new Error(`regions ${res.status}`);
  const payload = await res.json();
  const byId = new Map(payload.regions.map((r) => [r.id, r]));

  log("A", "probe-filler.mjs", "regions loaded", {
    vertexCount: payload.vertexCount,
    mmPerUnit: payload.mmPerUnit,
    regionCount: payload.regions.length
  });

  const mmPerUnit = payload.mmPerUnit;
  // Synthetic FLAME mesh: identity sourceIndex, unit sphere-ish verts
  const n = payload.vertexCount;
  const sourceIndex = new Uint32Array(n);
  const vertices = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    sourceIndex[i] = i;
    const t = (i / n) * Math.PI * 2;
    vertices[i * 3] = Math.cos(t) * 0.4;
    vertices[i * 3 + 1] = (i / n - 0.5) * 0.9;
    vertices[i * 3 + 2] = Math.sin(t) * 0.35 + 0.2;
  }

  for (const regionId of Object.keys(ALIASES)) {
    const ids = ALIASES[regionId];
    const masks = ids.map((id) => byId.get(id)).filter(Boolean);
    const weights = new Float32Array(n);
    let typicalMl = 0;
    let maxProjectionMm = 0;
    for (const mask of masks) {
      typicalMl += mask.typicalMl / masks.length;
      maxProjectionMm = Math.max(maxProjectionMm, mask.maxProjectionMm);
      const indices = decodeB64U32(mask.indices);
      const w = decodeB64F32(mask.weights);
      const byFlame = new Map();
      for (let i = 0; i < indices.length; i++) byFlame.set(indices[i], w[i]);
      for (let v = 0; v < n; v++) {
        const ww = byFlame.get(sourceIndex[v]);
        if (ww !== undefined && ww > weights[v]) weights[v] = ww;
      }
    }
    let peakW = 0;
    let nonZero = 0;
    for (let i = 0; i < n; i++) {
      if (weights[i] > peakW) peakW = weights[i];
      if (weights[i] > 0.05) nonZero++;
    }

    // Approximate volumePerUnit: assume ~region area from nonZero verts
    // Use a rough face-area stand-in: each weighted vert covers ~4 mm² * weight
    // (order-of-magnitude check, not exact triangle integral)
    const approxAreaMm2 = nonZero * 4;
    const perUnit = Math.max(approxAreaMm2 * peakW * 0.35, 1e-3); // mm³ per mesh-unit amp

    const volume = 80; // strong slider
    const intensity = 80;
    const naturalness = 70;
    const requestedMl = typicalMl * (volume / 50) * (intensity / 50);
    let amplitude = (requestedMl * 1000) / perUnit;
    const limitMm = maxProjectionMm * (1 - 0.35 * (naturalness / 100));
    let peakMm = amplitude * peakW * mmPerUnit;
    const limited = peakMm > limitMm;
    if (limited && peakMm > 1e-6) amplitude *= limitMm / peakMm;
    peakMm = amplitude * peakW * mmPerUnit;

    // Current visibility floor in FillerEngine (0.6 mm)
    let ampBoosted = amplitude;
    if (peakMm > 0 && peakMm < 0.6) ampBoosted *= 0.6 / peakMm;
    const peakAfterFloor = ampBoosted * peakW * mmPerUnit;

    // Proposed floor 2.2 mm for consultation visibility
    let ampVis = amplitude;
    if (peakMm > 0 && peakMm < 2.2) ampVis *= 2.2 / peakMm;
    // Also scale display by consultationGain when slider high
    const consultationGain = 1 + 1.4 * ((volume / 100) * (intensity / 100));
    const peakWithGain = Math.min(
      maxProjectionMm * 1.15,
      peakAfterFloor * consultationGain
    );

    log("C", "probe-filler.mjs", "amplitude estimate for region", {
      regionId,
      maskCount: masks.length,
      typicalMl,
      maxProjectionMm,
      nonZero,
      peakW: Number(peakW.toFixed(4)),
      requestedMl: Number(requestedMl.toFixed(3)),
      peakMmLimited: Number(peakMm.toFixed(3)),
      peakMmAfter06Floor: Number(peakAfterFloor.toFixed(3)),
      peakMmProposed: Number(peakWithGain.toFixed(3)),
      meshDeltaLimited: Number((peakMm / mmPerUnit).toFixed(6)),
      limited
    });
  }
}

main().catch((e) => {
  log("Z", "probe-filler.mjs", "probe failed", { error: String(e) });
  process.exit(1);
});
