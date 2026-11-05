/**
 * Vendors MediaPipe Vision WASM + face_landmarker model under public/mediapipe
 * so Analysis does not depend on jsDelivr / Google Storage at runtime.
 *
 * Safe to run repeatedly — skips files that are already present and large enough.
 */
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public", "mediapipe");
const WASM_OUT = path.join(OUT_DIR, "wasm");
const WASM_SRC = path.join(
  ROOT,
  "node_modules",
  "@mediapipe",
  "tasks-vision",
  "wasm"
);
const MODEL_NAME = "face_landmarker.task";
const MODEL_OUT = path.join(OUT_DIR, MODEL_NAME);
const MODEL_MIN_BYTES = 3_000_000;

const MODEL_URLS = [
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  // jsDelivr npm mirror of the same MediaPipe package path (fallback).
  "https://cdn.jsdelivr.net/gh/google-ai-edge/mediapipe-samples@main/examples/face_landmarker/js/face_landmarker.task"
];

const WASM_FILES = [
  "vision_wasm_internal.js",
  "vision_wasm_internal.wasm",
  "vision_wasm_module_internal.js",
  "vision_wasm_module_internal.wasm",
  "vision_wasm_nosimd_internal.js",
  "vision_wasm_nosimd_internal.wasm"
];

function ok(file, minBytes) {
  try {
    return fs.existsSync(file) && fs.statSync(file).size >= minBytes;
  } catch {
    return false;
  }
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const getter = url.startsWith("https") ? https : http;
    const req = getter.get(url, { timeout: 120_000 }, (res) => {
      if (
        res.statusCode >= 300 &&
        res.statusCode < 400 &&
        res.headers.location
      ) {
        file.close();
        fs.unlink(dest, () => {});
        download(res.headers.location, dest).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) {
        file.close();
        fs.unlink(dest, () => {});
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        return;
      }
      res.pipe(file);
      file.on("finish", () => file.close(() => resolve()));
    });
    req.on("timeout", () => {
      req.destroy();
      file.close();
      fs.unlink(dest, () => {});
      reject(new Error(`Timeout downloading ${url}`));
    });
    req.on("error", (err) => {
      file.close();
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

function copyWasm() {
  if (!fs.existsSync(WASM_SRC)) {
    throw new Error(
      `Missing ${WASM_SRC}. Run npm install so @mediapipe/tasks-vision is present.`
    );
  }
  fs.mkdirSync(WASM_OUT, { recursive: true });
  for (const name of WASM_FILES) {
    const src = path.join(WASM_SRC, name);
    const dest = path.join(WASM_OUT, name);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing MediaPipe wasm file: ${src}`);
    }
    if (ok(dest, 1_000) && fs.statSync(dest).size === fs.statSync(src).size) {
      continue;
    }
    fs.copyFileSync(src, dest);
    console.log(`[ensure-mediapipe] copied ${name}`);
  }
}

async function ensureModel() {
  if (ok(MODEL_OUT, MODEL_MIN_BYTES)) {
    console.log(`[ensure-mediapipe] model present (${fs.statSync(MODEL_OUT).size} bytes)`);
    return;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const temporary = `${MODEL_OUT}.tmp`;
  let lastError = null;

  for (const url of MODEL_URLS) {
    try {
      console.log(`[ensure-mediapipe] downloading model from ${url}`);
      await download(url, temporary);
      if (!ok(temporary, MODEL_MIN_BYTES)) {
        throw new Error("Downloaded model is too small");
      }
      fs.renameSync(temporary, MODEL_OUT);
      console.log(
        `[ensure-mediapipe] model ready (${fs.statSync(MODEL_OUT).size} bytes)`
      );
      return;
    } catch (err) {
      lastError = err;
      try {
        fs.unlinkSync(temporary);
      } catch {
        // ignore
      }
      console.warn(
        `[ensure-mediapipe] download failed: ${err instanceof Error ? err.message : err}`
      );
    }
  }

  throw new Error(
    `Could not download ${MODEL_NAME}. Place it manually at ${MODEL_OUT}. Last error: ${
      lastError instanceof Error ? lastError.message : lastError
    }`
  );
}

async function main() {
  copyWasm();
  await ensureModel();
  console.log("[ensure-mediapipe] public/mediapipe is ready");
}

main().catch((err) => {
  console.error(`[ensure-mediapipe] ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
