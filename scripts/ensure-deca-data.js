/**
 * Downloads the small DECA runtime data files that FLAME needs to start.
 * Safe to run repeatedly — skips files that are already present.
 */
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const ROOT = path.resolve(__dirname, "..");
const MODELS = path.join(ROOT, "services", "reconstruction", "models", "DECA");
const DATA_DIR = path.join("C:", "elviora-py", "Lib", "site-packages", "data");
const BASE =
  "https://raw.githubusercontent.com/yfeng95/DECA/master/data/";

const RUNTIME_FILES = [
  { name: "landmark_embedding.npy", minBytes: 10_000 },
  { name: "fixed_displacement_256.npy", minBytes: 10_000 },
  { name: "texture_data_256.npy", minBytes: 10_000 },
  { name: "uv_face_mask.png", minBytes: 1_000 },
  { name: "uv_face_eye_mask.png", minBytes: 1_000 },
  { name: "mean_texture.jpg", minBytes: 1_000 }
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
    const req = getter.get(url, (res) => {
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
    req.on("error", (err) => {
      file.close();
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

function copyIfPresent(src, dest) {
  if (!ok(src, 1)) {
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

async function ensure() {
  fs.mkdirSync(MODELS, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });

  // Sync weight files the user already has into site-packages/data.
  for (const name of [
    "generic_model.pkl",
    "head_template.obj",
    "deca_model.tar",
    "FLAME_albedo_from_BFM.npz"
  ]) {
    copyIfPresent(path.join(MODELS, name), path.join(DATA_DIR, name));
  }

  let downloaded = 0;
  for (const { name, minBytes } of RUNTIME_FILES) {
    const inModels = path.join(MODELS, name);
    const inData = path.join(DATA_DIR, name);

    if (ok(inData, minBytes)) {
      if (!ok(inModels, minBytes)) {
        copyIfPresent(inData, inModels);
      }
      continue;
    }
    if (ok(inModels, minBytes)) {
      copyIfPresent(inModels, inData);
      continue;
    }

    process.stdout.write(`[ensure-deca] downloading ${name}... `);
    const tmp = `${inData}.partial`;
    try {
      await download(`${BASE}${name}`, tmp);
      if (!ok(tmp, minBytes)) {
        throw new Error("download too small / empty");
      }
      fs.renameSync(tmp, inData);
      copyIfPresent(inData, inModels);
      downloaded += 1;
      console.log("ok");
    } catch (err) {
      try {
        fs.unlinkSync(tmp);
      } catch {
        // ignore
      }
      console.log("FAILED");
      console.error(`  ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const missing = RUNTIME_FILES.filter(
    ({ name, minBytes }) => !ok(path.join(DATA_DIR, name), minBytes)
  ).map((f) => f.name);

  if (missing.length) {
    console.error(
      `[ensure-deca] Still missing: ${missing.join(", ")}. 3D reconstruction will not work until these are present.`
    );
    return 1;
  }

  if (downloaded > 0) {
    console.log(`[ensure-deca] Ready — fetched ${downloaded} file(s).`);
  } else {
    console.log("[ensure-deca] DECA runtime data already present.");
  }
  return 0;
}

ensure()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
