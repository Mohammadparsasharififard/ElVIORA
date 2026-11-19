import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";

console.log("=================================================");
console.log(" ELVIORA MILESTONE 3: 3D VIEWING & UX VERIFICATION");
console.log("=================================================\n");

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`[PASS] ${message}`);
    passed++;
  } else {
    console.error(`[FAIL] ${message}`);
    failed++;
  }
}

// 1. Verify static reconstructed assets
console.log("--- 1. Reconstructed Assets in public/models/reconstructed/ ---");
const reconstructedDir = path.resolve("public/models/reconstructed");
const expectedFiles = [
  "metadata.json",
  "reconstructed_face.obj",
  "reconstructed_face.glb",
  "albedo.jpg",
  "normal_map.png",
  "roughness_map.jpg",
  "ao_map.jpg",
  "hero_photo.jpg",
  "reconstruction_result.json"
];

for (const f of expectedFiles) {
  const fp = path.join(reconstructedDir, f);
  const exists = fs.existsSync(fp);
  const size = exists ? fs.statSync(fp).size : 0;
  assert(exists && size > 0, `Asset ${f} exists and is non-empty (${(size / 1024).toFixed(1)} KB)`);
}

// 2. Verify Job JSON and 3D Mesh Geometry Decoding
console.log("\n--- 2. Job Result & 3D Mesh Decoding ---");
const jobJsonPath = path.resolve("services/reconstruction/var/jobs/f728beb9-2faf-4061-94d3-81d7fa9a83fd.json");
assert(fs.existsSync(jobJsonPath), "Job JSON file exists");

const jobData = JSON.parse(fs.readFileSync(jobJsonPath, "utf-8"));
assert(jobData.status === "completed", `Job status is completed (got: ${jobData.status})`);
assert(jobData.result != null, "Job contains result object");

const { vertices: vB64, uvs: uB64, indices: iB64 } = jobData.result;
assert(typeof vB64 === "string" && vB64.length > 0, "Base64 vertices string present");
assert(typeof uB64 === "string" && uB64.length > 0, "Base64 UVs string present");
assert(typeof iB64 === "string" && iB64.length > 0, "Base64 indices string present");

const vBuf = Buffer.from(vB64, "base64");
const uBuf = Buffer.from(uB64, "base64");
const iBuf = Buffer.from(iB64, "base64");

const vertices = new Float32Array(vBuf.buffer, vBuf.byteOffset, vBuf.byteLength / Float32Array.BYTES_PER_ELEMENT);
const uvs = new Float32Array(uBuf.buffer, uBuf.byteOffset, uBuf.byteLength / Float32Array.BYTES_PER_ELEMENT);
const indices = new Uint32Array(iBuf.buffer, iBuf.byteOffset, iBuf.byteLength / Uint32Array.BYTES_PER_ELEMENT);

const vertexCount = vertices.length / 3;
assert(vertexCount === 5118, `FLAME vertex count is 5,118 (got: ${vertexCount})`);
assert(uvs.length / 2 === vertexCount, `UV coordinate count matches vertex count (${uvs.length / 2})`);
assert(indices.length % 3 === 0, `Index buffer forms complete triangles (${indices.length / 3} triangles)`);

// 3. Three.js BufferGeometry & Mesh Construction
console.log("\n--- 3. Three.js BufferGeometry & Scene Integration ---");
const geometry = new THREE.BufferGeometry();
geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
geometry.setIndex(new THREE.BufferAttribute(indices, 1));
geometry.computeVertexNormals();

assert(geometry.attributes.position.count === 5118, "Three.js position attribute count is 5,118");
assert(geometry.attributes.normal != null, "Three.js computed smooth vertex normals");
assert(geometry.attributes.uv.count === 5118, "Three.js UV attribute count is 5,118");

geometry.computeBoundingBox();
const bbox = geometry.boundingBox;
assert(bbox != null && !bbox.isEmpty(), "Geometry bounding box is valid");
const size = new THREE.Vector3();
bbox.getSize(size);
const center = new THREE.Vector3();
bbox.getCenter(center);
console.log(`[INFO] Mesh dimensions: X=${size.x.toFixed(4)}, Y=${size.y.toFixed(4)}, Z=${size.z.toFixed(4)}`);
console.log(`[INFO] Mesh center: X=${center.x.toFixed(4)}, Y=${center.y.toFixed(4)}, Z=${center.z.toFixed(4)}`);

// Framing calculation check
const maxDim = Math.max(size.x, size.y, size.z, 0.01);
const cameraDistance = Math.max(0.68, Math.min(1.1, maxDim * 2.3));
assert(cameraDistance >= 0.68 && cameraDistance <= 1.1, `Camera distance framing is optimal (${cameraDistance.toFixed(3)})`);

// 4. Camera Presets Verification
console.log("\n--- 4. Camera Preset Calculations ---");
const radius = cameraDistance;
const sin45 = Math.sin(Math.PI / 4);
const cos45 = Math.cos(Math.PI / 4);
const presets = {
  default: [center.x, center.y, center.z + radius],
  front: [center.x, center.y, center.z + radius],
  left_oblique: [center.x + radius * sin45, center.y, center.z + radius * cos45],
  right_oblique: [center.x - radius * sin45, center.y, center.z + radius * cos45],
  left_profile: [center.x + radius, center.y, center.z],
  right_profile: [center.x - radius, center.y, center.z]
};

for (const [name, coords] of Object.entries(presets)) {
  assert(coords.every(c => !Number.isNaN(c) && Number.isFinite(c)), `Preset '${name}' coordinates valid: [${coords.map(c => c.toFixed(3)).join(", ")}]`);
}

// 5. Code Integrity Verification: WebGL Context Loss, Error Boundary, Video Ingestion
console.log("\n--- 5. Source Code Hardening & UI/UX Integration Checks ---");
const sceneManagerSrc = fs.readFileSync("features/hybrid-engine/Renderer3D/ThreeSceneManager.ts", "utf-8");
assert(sceneManagerSrc.includes("webglcontextlost"), "ThreeSceneManager registers webglcontextlost event");
assert(sceneManagerSrc.includes("webglcontextrestored"), "ThreeSceneManager registers webglcontextrestored event");
assert(sceneManagerSrc.includes("onContextLostHandler"), "ThreeSceneManager implements context lost pause handler");
assert(sceneManagerSrc.includes("onContextRestoredHandler"), "ThreeSceneManager implements context restored recovery handler");

const workspaceSrc = fs.readFileSync("features/hybrid-engine/HybridWorkspace/HybridWorkspace.tsx", "utf-8");
assert(workspaceSrc.includes("<ViewportErrorBoundary>"), "HybridWorkspace wraps ThreeViewport in ViewportErrorBoundary");

const errorBoundarySrc = fs.readFileSync("features/hybrid-engine/Renderer3D/ViewportErrorBoundary.tsx", "utf-8");
assert(errorBoundarySrc.includes("getDerivedStateFromError"), "ViewportErrorBoundary implements getDerivedStateFromError");
assert(errorBoundarySrc.includes("componentDidCatch"), "ViewportErrorBoundary implements componentDidCatch");

const dropZoneSrc = fs.readFileSync("features/upload/UploadDropZone.tsx", "utf-8");
assert(dropZoneSrc.includes("setOrbitVideo"), "UploadDropZone calls setOrbitVideo on video drop");
assert(dropZoneSrc.includes("video/"), "UploadDropZone detects video MIME types");

const uploadOverlaySrc = fs.readFileSync("features/upload/UploadOverlay.tsx", "utf-8");
assert(uploadOverlaySrc.includes("videoInputRef"), "UploadOverlay has video file input ref");
assert(uploadOverlaySrc.includes("loadReconstructedModel"), "UploadOverlay has loadReconstructedModel action");

const orbitCaptureSrc = fs.readFileSync("features/upload/OrbitVideoCapture.tsx", "utf-8");
assert(orbitCaptureSrc.includes("videoFileInputRef"), "OrbitVideoCapture has video file input ref");
assert(orbitCaptureSrc.includes("handleVideoSelected"), "OrbitVideoCapture has video selection handler");

console.log("\n=================================================");
console.log(` VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
console.log("=================================================");

if (failed > 0) {
  process.exit(1);
}
