/**
 * Start reconstruction API + Next.js in one process group.
 * Usage: npm run start:all
 *
 * Single-owner rules:
 * - If API + web are already healthy, open the browser and exit (do not kill).
 * - Refuse a second start:all via a PID lockfile.
 * - Only free ports when the stack is broken/stale, never when health is green.
 */
const { spawn, execSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const net = require("net");
const http = require("http");

const root = path.resolve(__dirname, "..");
const modelsDir = path.join(root, "services", "reconstruction", "models", "DECA");
const serviceDir = path.join(root, "services", "reconstruction");
function isRunnable(bin) {
  try {
    execSync(`"${bin}" --version`, { stdio: "ignore", timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

function resolvePython() {
  if (process.env.PYTHON_PATH && isRunnable(process.env.PYTHON_PATH)) {
    return process.env.PYTHON_PATH;
  }
  const defaultVenv = "C:\\elviora-py\\Scripts\\python.exe";
  if (isRunnable(defaultVenv)) {
    return defaultVenv;
  }
  const localVenv = path.join(serviceDir, ".venv", "Scripts", "python.exe");
  if (isRunnable(localVenv)) {
    return localVenv;
  }
  try {
    const which = execSync("where.exe python", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim()
      .split(/\r?\n/)[0];
    if (which && isRunnable(which)) return which;
  } catch {}
  return "python";
}

const python = resolvePython();
const port = process.env.RECONSTRUCTION_PORT || "8001";
const lockPath = path.join(root, ".elviora-start.lock");
const apiLogPath = path.join(serviceDir, "var", "api.log");

let apiLogStream = null;

function openApiLog() {
  try {
    fs.mkdirSync(path.dirname(apiLogPath), { recursive: true });
    // Truncate per session so the file never grows without bound.
    apiLogStream = fs.createWriteStream(apiLogPath, { flags: "w" });
    apiLogStream.write(
      `===== ElVIORA API log ${new Date().toISOString()} =====\n`
    );
  } catch {
    apiLogStream = null;
  }
}

function apiLog(line) {
  try {
    apiLogStream?.write(`${new Date().toISOString()} ${line}\n`);
  } catch {
    // never let logging break the launcher
  }
}

function prefixPipe(child, tag) {
  const paint = (buf, stream) => {
    const text = buf.toString();
    for (const line of text.split(/\r?\n/)) {
      if (line.length) {
        stream.write(`[${tag}] ${line}\n`);
        if (tag === "api") {
          apiLog(line);
        }
      }
    }
  };
  child.stdout?.on("data", (d) => paint(d, process.stdout));
  child.stderr?.on("data", (d) => paint(d, process.stderr));
}

function fail(msg) {
  console.error(`[start-all] ${msg}`);
  process.exit(1);
}

function httpOk(url, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 400);
    });
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.on("error", () => resolve(false));
  });
}

async function stackHealthy() {
  const api = await httpOk(`http://127.0.0.1:${port}/health`, 2500);
  if (!api) {
    return false;
  }
  return httpOk("http://127.0.0.1:3000", 2500);
}

function openBrowser() {
  if (process.platform !== "win32") {
    return;
  }
  try {
    spawn("cmd", ["/c", "start", "", "http://localhost:3000"], {
      stdio: "ignore",
      windowsHide: true,
      detached: true
    }).unref();
  } catch {
    // ignore
  }
}

function processAlive(pid) {
  if (!pid || !Number.isFinite(pid)) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function readLock() {
  try {
    const raw = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    return raw;
  } catch {
    return null;
  }
}

function writeLock() {
  fs.writeFileSync(
    lockPath,
    JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }),
    "utf8"
  );
}

function clearLock() {
  try {
    const lock = readLock();
    if (lock && lock.pid === process.pid) {
      fs.unlinkSync(lockPath);
    }
  } catch {
    // ignore
  }
}

function acquireLock() {
  const existing = readLock();
  if (existing && processAlive(existing.pid) && existing.pid !== process.pid) {
    return {
      ok: false,
      message: `ElVIORA is already started by PID ${existing.pid}. Open http://localhost:3000 — do not launch again.`
    };
  }
  writeLock();
  return { ok: true };
}

function freePortWindows(portNum) {
  if (process.platform !== "win32") {
    return;
  }
  try {
    const out = execSync(`netstat -ano | findstr :${portNum}`, {
      encoding: "utf8",
      windowsHide: true
    });
    const pids = new Set();
    for (const line of out.split(/\r?\n/)) {
      if (!line.includes("LISTENING")) {
        continue;
      }
      const parts = line.trim().split(/\s+/);
      const pid = parts[parts.length - 1];
      if (pid && /^\d+$/.test(pid) && pid !== "0") {
        pids.add(pid);
      }
    }
    for (const pid of pids) {
      console.warn(`[start-all] Stale port ${portNum} — stopping PID ${pid}`);
      try {
        execSync(`taskkill /PID ${pid} /F /T`, {
          stdio: "ignore",
          windowsHide: true
        });
      } catch {
        // ignore
      }
    }
  } catch {
    // findstr exits 1 when nothing matches
  }
}

function waitForPortFree(portNum, timeoutMs = 8000) {
  const started = Date.now();
  return new Promise((resolve) => {
    const tryOnce = () => {
      const socket = net.connect({ host: "127.0.0.1", port: Number(portNum) });
      socket.on("connect", () => {
        socket.destroy();
        if (Date.now() - started > timeoutMs) {
          resolve(false);
          return;
        }
        setTimeout(tryOnce, 400);
      });
      socket.on("error", () => {
        resolve(true);
      });
    };
    tryOnce();
  });
}

function waitForPortListening(portNum, timeoutMs = 45000) {
  const started = Date.now();
  return new Promise((resolve) => {
    const tryOnce = () => {
      const socket = net.connect({ host: "127.0.0.1", port: Number(portNum) });
      socket.on("connect", () => {
        socket.destroy();
        resolve(true);
      });
      socket.on("error", () => {
        if (Date.now() - started > timeoutMs) {
          resolve(false);
          return;
        }
        setTimeout(tryOnce, 500);
      });
    };
    tryOnce();
  });
}

async function main() {
  if (python !== "python" && !fs.existsSync(python)) {
    fail(
      `Python interpreter not found at ${python}. Install Python with torch + fastapi first.`
    );
  }

  // Healthy stack: reuse only when source is not newer than the session.
  // Otherwise free ports and restart so photo-match / bake edits actually load.
  if (await stackHealthy()) {
    const lock = readLock();
    const startedMs = lock?.startedAt ? Date.parse(lock.startedAt) : 0;
    const watchFiles = [
      "features/hybrid-engine/Renderer3D/ThreeSceneManager.ts",
      "features/hybrid-engine/HybridWorkspace/HybridWorkspace.tsx",
      "services/reconstruction/app/uv_bake.py",
      "services/reconstruction/app/face_pipeline.py",
      "scripts/start-all.js"
    ];
    let newerSource = null;
    for (const rel of watchFiles) {
      try {
        const st = fs.statSync(path.join(root, rel));
        if (!startedMs || st.mtimeMs > startedMs + 1000) {
          newerSource = rel;
          break;
        }
      } catch {
        // missing file — ignore
      }
    }
    const forcePath = path.join(root, ".elviora-force-restart");
    const forceRestart = fs.existsSync(forcePath);
    if (!newerSource && !forceRestart) {
      console.log("[start-all] ElVIORA is already running.");
      console.log("[start-all] Opening http://localhost:3000");
      openBrowser();
      process.exit(0);
    }
    console.log(
      `[start-all] Restarting to load updated code${
        newerSource ? ` (${newerSource})` : " (force flag)"
      }…`
    );
    try {
      if (forceRestart) {
        fs.unlinkSync(forcePath);
      }
    } catch {
      // ignore
    }
    freePortWindows(port);
    freePortWindows("3000");
    await waitForPortFree(port);
    await waitForPortFree("3000");
    try {
      fs.unlinkSync(lockPath);
    } catch {
      // ignore
    }
  }

  const lock = acquireLock();
  if (!lock.ok) {
    // Lock says another start-all owns the session; if health is somehow down,
    // clear a dead lock and continue, otherwise refuse.
    if (await stackHealthy()) {
      console.log(`[start-all] ${lock.message}`);
      openBrowser();
      process.exit(0);
    }
    const stale = readLock();
    if (stale && !processAlive(stale.pid)) {
      try {
        fs.unlinkSync(lockPath);
      } catch {
        // ignore
      }
    } else if (stale && processAlive(stale.pid)) {
      fail(lock.message);
    }
    writeLock();
  }

  process.on("exit", clearLock);

  const required = [
    "deca_model.tar",
    "FLAME_albedo_from_BFM.npz",
    "head_template.obj",
    "generic_model.pkl"
  ];
  const missing = required.filter((f) => {
    const p = path.join(modelsDir, f);
    return !fs.existsSync(p) || fs.statSync(p).size === 0;
  });
  if (missing.length) {
    console.warn(
      `[start-all] WARNING: missing/empty model files in ${modelsDir}: ${missing.join(", ")}`
    );
  }

  try {
    execSync(`node "${path.join(root, "scripts", "ensure-deca-data.js")}"`, {
      cwd: root,
      stdio: "inherit",
      windowsHide: true
    });
  } catch {
    console.warn(
      "[start-all] DECA data check failed — 3D reconstruction may be unavailable."
    );
  }

  try {
    execSync(
      `node "${path.join(root, "scripts", "ensure-mediapipe-assets.js")}"`,
      {
        cwd: root,
        stdio: "inherit",
        windowsHide: true
      }
    );
  } catch {
    console.warn(
      "[start-all] MediaPipe assets missing — Analysis may show Failed to fetch until you run: node scripts/ensure-mediapipe-assets.js"
    );
  }

  // Ports are only freed when the stack is NOT healthy (stale listeners).
  freePortWindows(port);
  freePortWindows("3000");
  const apiFree = await waitForPortFree(port);
  if (!apiFree) {
    fail(
      `Port ${port} is still busy. Close the other ElVIORA window, then try again.`
    );
  }

  console.log("");
  console.log("=== ElVIORA ===");
  console.log(`  App:    http://localhost:3000`);
  console.log(`  Health: http://localhost:${port}/health`);
  console.log(`  Models: ${modelsDir}`);
  console.log("  Press Ctrl+C to stop");
  console.log("");

  const decaSrc = "C:\\elviora-py\\DECA-master";
  const pythonPathParts = [serviceDir];
  if (fs.existsSync(path.join(decaSrc, "decalib"))) {
    pythonPathParts.unshift(decaSrc);
  }
  const existingPythonPath = process.env.PYTHONPATH || "";
  const apiEnv = {
    ...process.env,
    DECA_ENABLED: "true",
    DECA_MODEL_PATH: modelsDir,
    PYTHONPATH: [...pythonPathParts, existingPythonPath]
      .filter(Boolean)
      .join(path.delimiter),
    TORCHDYNAMO_DISABLE: "1",
    TORCH_COMPILE_DISABLE: "1",
    COLMAP_BIN:
      process.env.COLMAP_BIN || "C:\\elviora-tools\\COLMAP\\bin\\colmap.exe",
    OPENMVS_BIN:
      process.env.OPENMVS_BIN ||
      "C:\\elviora-tools\\OpenMVS\\vc17\\x64\\Release",
    ELVIORA_TOOLS_ROOT: process.env.ELVIORA_TOOLS_ROOT || "C:\\elviora-tools",
    PATH: [
      path.dirname(python),
      "C:\\elviora-tools\\COLMAP\\bin",
      "C:\\elviora-tools\\OpenMVS\\vc17\\x64\\Release",
      process.env.PATH || ""
    ].join(path.delimiter),
    HQ_TARGET_VERTS: process.env.HQ_TARGET_VERTS || "60000"
  };
  if (fs.existsSync("C:\\elviora-py")) {
    apiEnv.VIRTUAL_ENV = "C:\\elviora-py";
    apiEnv.PYTHONNOUSERSITE = "1";
  }

  let shuttingDown = false;
  const children = [];
  const MAX_API_RESTARTS = 5;
  const API_RESTART_DELAY_MS = 3000;
  let apiRestarts = 0;

  openApiLog();

  setTimeout(() => {
    waitForPortListening(3000, 45000).then((ready) => {
      if (!ready || shuttingDown) {
        return;
      }
      openBrowser();
    });
  }, 1500);

  function shutdown(code = 0) {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    clearLock();
    for (const child of children) {
      try {
        if (child.pid && !child.killed) {
          if (process.platform === "win32") {
            spawn("taskkill", ["/pid", String(child.pid), "/f", "/t"], {
              stdio: "ignore",
              windowsHide: true
            });
          } else {
            child.kill("SIGTERM");
          }
        }
      } catch {
        // ignore
      }
    }
    try {
      apiLogStream?.end();
    } catch {
      // ignore
    }
    process.exit(code);
  }

  function startApi() {
    const api = spawn(
      python,
      ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", port],
      {
        cwd: serviceDir,
        env: apiEnv,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true
      }
    );
    prefixPipe(api, "api");
    children.push(api);
    apiLog(`[start-all] API started (pid ${api.pid})`);

    api.on("exit", (code) => {
      const index = children.indexOf(api);
      if (index !== -1) {
        children.splice(index, 1);
      }
      if (shuttingDown) {
        return;
      }
      console.error(`[api] exited with code ${code}`);
      apiLog(`[start-all] API exited with code ${code}`);

      if (apiRestarts >= MAX_API_RESTARTS) {
        console.error(
          `[start-all] API crashed ${MAX_API_RESTARTS} times — giving up. ` +
            "See services/reconstruction/var/api.log, fix the cause, then restart with RUN ElVIORA.cmd."
        );
        apiLog(
          `[start-all] Giving up after ${MAX_API_RESTARTS} restarts — manual restart required.`
        );
        return;
      }

      apiRestarts += 1;
      console.error(
        `[start-all] Restarting reconstruction API in ${API_RESTART_DELAY_MS / 1000}s ` +
          `(attempt ${apiRestarts}/${MAX_API_RESTARTS})…`
      );
      apiLog(
        `[start-all] Restarting API (attempt ${apiRestarts}/${MAX_API_RESTARTS})`
      );
      setTimeout(() => {
        if (!shuttingDown) {
          startApi();
        }
      }, API_RESTART_DELAY_MS);
    });

    return api;
  }

  startApi();

  const web = spawn(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["run", "dev"],
    {
      cwd: root,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      shell: process.platform === "win32"
    }
  );
  prefixPipe(web, "web");
  children.push(web);

  web.on("exit", (code) => {
    if (shuttingDown) {
      return;
    }
    console.error(`[web] exited with code ${code}`);
    shutdown(code ?? 1);
  });

  process.on("SIGINT", () => shutdown(0));
  process.on("SIGTERM", () => shutdown(0));
}

main().catch((err) => {
  clearLock();
  fail(err instanceof Error ? err.message : String(err));
});
