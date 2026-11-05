import type { CameraProjection, FaceMeshData } from "../core/types";

export interface ThreeSceneOptions {
  wireframe: boolean;
  hdriEnabled: boolean;
  projection: CameraProjection;
}

export interface ThreeSceneManagerApi {
  mount(container: HTMLElement): void;
  unmount(): void;
  resize(width: number, height: number): void;
  setMesh(mesh: FaceMeshData | null): void;
  updateMesh(mesh: FaceMeshData): void;
  setPlaceholderMesh(): void;
  setRegionHighlight(weights: Float32Array | null): void;
  setWireframe(enabled: boolean): void;
  setProjection(projection: CameraProjection): void;
  setHdriEnabled(enabled: boolean): void;
  orbit(deltaX: number, deltaY: number): void;
  pan(deltaX: number, deltaY: number): void;
  zoom(delta: number): void;
  resetCamera(): void;
  setCameraPreset(preset: "front" | "left_profile" | "right_profile" | "default"): void;
  render(): void;
  dispose(): void;
}

export async function createThreeSceneManager(): Promise<ThreeSceneManagerApi> {
  const THREE = await import("three");
  const { OrbitControls } = await import(
    "three/examples/jsm/controls/OrbitControls.js"
  );
  const { EffectComposer } = await import(
    "three/examples/jsm/postprocessing/EffectComposer.js"
  );
  const { RenderPass } = await import(
    "three/examples/jsm/postprocessing/RenderPass.js"
  );
  const { UnrealBloomPass } = await import(
    "three/examples/jsm/postprocessing/UnrealBloomPass.js"
  );
  const { OutputPass } = await import(
    "three/examples/jsm/postprocessing/OutputPass.js"
  );

  let container: HTMLElement | null = null;
  let renderer: InstanceType<typeof THREE.WebGLRenderer> | null = null;
  let scene: InstanceType<typeof THREE.Scene> | null = null;
  let camera: InstanceType<
    typeof THREE.PerspectiveCamera | typeof THREE.OrthographicCamera
  > | null = null;
  let controls: InstanceType<typeof OrbitControls> | null = null;
  let meshObject: InstanceType<typeof THREE.Object3D> | null = null;
  let meshTextureKey: string | null = null;
  let animationId: number | null = null;
  let wireframe = false;
  let projection: CameraProjection = "perspective";
  let hdriEnabled = true;
  let environmentMap: InstanceType<typeof THREE.Texture> | null = null;
  let pmremGenerator: InstanceType<typeof THREE.PMREMGenerator> | null = null;
  let composer: InstanceType<typeof EffectComposer> | null = null;
  let bloomPass: InstanceType<typeof UnrealBloomPass> | null = null;

  const fitCameraToMesh = (target: InstanceType<typeof THREE.Object3D>) => {
    if (!camera || !controls) {
      return;
    }

    const box = new THREE.Box3().setFromObject(target);
    if (box.isEmpty()) {
      return;
    }

    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.01);
    const distance = Math.max(1.6, maxDim * 2.6);

    camera.position.set(center.x, center.y, center.z + distance);
    controls.target.copy(center);
    controls.minDistance = maxDim * 0.6;
    controls.maxDistance = maxDim * 6;
    controls.update();
  };

  const applyEnvironment = (enabled: boolean) => {
    if (!scene || !renderer) {
      return;
    }

    if (!enabled) {
      scene.environment = null;
      return;
    }

    if (!pmremGenerator) {
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      pmremGenerator.compileEquirectangularShader();
    }

    if (!environmentMap) {
      // Neutral white studio dome. Kept achromatic and dim so it adds specular
      // life to eyes/lips without tinting the photographic albedo.
      const envScene = new THREE.Scene();
      const dome = new THREE.HemisphereLight(0xffffff, 0xbfc4c8, 0.9);
      const softbox = new THREE.DirectionalLight(0xffffff, 0.7);
      softbox.position.set(1.5, 2.5, 3.5);
      envScene.add(dome, softbox);
      environmentMap = pmremGenerator.fromScene(envScene, 0.06).texture;
      envScene.clear();
    }

    scene.environment = environmentMap;
  };

  const createCamera = (width: number, height: number) => {
    if (projection === "orthographic") {
      const aspect = width / height;
      const frustum = 2.2;
      return new THREE.OrthographicCamera(
        (-frustum * aspect) / 2,
        (frustum * aspect) / 2,
        frustum / 2,
        -frustum / 2,
        0.1,
        100
      );
    }

    return new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
  };

  const SCENE_BG = 0x12261f;

  /**
   * Photo-faithful lighting. The atlas is already a photograph, so total
   * irradiance on camera-facing skin is held near 1.0: the render reproduces
   * the capture's own tones, and the directional part only restores the sense
   * of volume that flat unlit shading loses. All lights are achromatic so the
   * patient's skin tone is never shifted.
   */
  const setupLighting = (targetScene: InstanceType<typeof THREE.Scene>) => {
    // Clinic key/fill: enough directional contrast for cheek/jaw volume while
    // staying near unity so photographic albedo is not crushed.
    const ambient = new THREE.AmbientLight(0xffffff, 0.42);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x8e949a, 0.22);
    const key = new THREE.DirectionalLight(0xffffff, 0.42);
    key.position.set(0.55, 1.55, 2.85);
    const fill = new THREE.DirectionalLight(0xffffff, 0.22);
    fill.position.set(-2.1, 0.55, 2.0);
    const rim = new THREE.DirectionalLight(0xffffff, 0.1);
    rim.position.set(0.15, 1.35, -2.6);
    targetScene.add(ambient, hemi, key, fill, rim);
  };

  const createPlaceholder = () => {
    // Low-poly head stand-in is confusing (reads as a finished "sphere" face).
    // Use a simple ground ring + axis cue so users know reconstruction hasn't loaded.
    const group = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.02, 8, 48),
      new THREE.MeshStandardMaterial({
        color: 0x4a4a58,
        metalness: 0.1,
        roughness: 0.8,
        transparent: true,
        opacity: 0.7
      })
    );
    ring.rotation.x = Math.PI / 2;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.7, 32),
      new THREE.MeshStandardMaterial({
        color: 0x1a1a22,
        metalness: 0.05,
        roughness: 0.9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = -0.01;
    group.add(ring, disc);
    return group;
  };

  const textureKey = (mesh: FaceMeshData) =>
    [
      mesh.texture instanceof HTMLCanvasElement
        ? `${mesh.texture.width}x${mesh.texture.height}`
        : mesh.texture
          ? "textured"
          : "none",
      mesh.normalMap ? "n" : "-",
      mesh.roughnessMap ? "r" : "-",
      mesh.aoMap ? "a" : "-"
    ].join(":");

  /**
   * UV unwrapping splits one FLAME vertex into several mesh vertices, so
   * `computeVertexNormals` leaves a visible shading crack down every seam
   * (forehead, ears, neck). Averaging normals per FLAME vertex closes them.
   */
  const weldNormalsAcrossUvSeams = (
    geometry: InstanceType<typeof THREE.BufferGeometry>,
    sourceIndex: Uint32Array | undefined
  ) => {
    const normals = geometry.getAttribute("normal") as
      | InstanceType<typeof THREE.BufferAttribute>
      | undefined;
    // #region agent log
    void import("@/lib/agent-debug-log").then(({ agentDebugLog }) =>
      agentDebugLog({
        hypothesisId: "G",
        location: "ThreeSceneManager.ts:weldNormalsAcrossUvSeams",
        message: "seam normal weld attempt",
        data: {
          hasSourceIndex: Boolean(sourceIndex),
          sourceIndexLen: sourceIndex?.length ?? 0,
          normalCount: normals?.count ?? 0,
          willWeld: Boolean(
            sourceIndex && normals && sourceIndex.length === normals.count
          )
        }
      })
    );
    // #endregion
    if (!sourceIndex || !normals || sourceIndex.length !== normals.count) {
      return;
    }

    let maxSource = 0;
    for (let i = 0; i < sourceIndex.length; i += 1) {
      maxSource = Math.max(maxSource, sourceIndex[i]);
    }

    const summed = new Float32Array((maxSource + 1) * 3);
    for (let i = 0; i < sourceIndex.length; i += 1) {
      const base = sourceIndex[i] * 3;
      summed[base] += normals.getX(i);
      summed[base + 1] += normals.getY(i);
      summed[base + 2] += normals.getZ(i);
    }

    for (let i = 0; i < sourceIndex.length; i += 1) {
      const base = sourceIndex[i] * 3;
      const x = summed[base];
      const y = summed[base + 1];
      const z = summed[base + 2];
      const length = Math.hypot(x, y, z);
      if (length > 1e-6) {
        normals.setXYZ(i, x / length, y / length, z / length);
      }
    }
    normals.needsUpdate = true;
  };

  const buildMeshFromData = (mesh: FaceMeshData) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(mesh.vertices.slice(), 3)
    );
    geometry.setAttribute("uv", new THREE.BufferAttribute(mesh.uvs.slice(), 2));
    // aoMap samples uv2 in three.js; reuse the same atlas UVs.
    geometry.setAttribute("uv2", new THREE.BufferAttribute(mesh.uvs.slice(), 2));
    geometry.setIndex(new THREE.BufferAttribute(mesh.indices.slice(), 1));
    // Always present, even at full strength: botox adds it after the mesh is
    // already on screen, and a missing attribute cannot be filled in later
    // without recompiling the shader.
    const damp =
      mesh.wrinkleDamp?.slice() ??
      new Float32Array(mesh.vertices.length / 3).fill(1);
    geometry.setAttribute("wrinkleDamp", new THREE.BufferAttribute(damp, 1));
    geometry.computeVertexNormals();
    weldNormalsAcrossUvSeams(geometry, mesh.sourceIndex);
    return geometry;
  };

  const makeUvTexture = (
    source: NonNullable<FaceMeshData["texture"]>,
    colorSpace?: string
  ) => {
    const texture = new THREE.Texture(source);
    // The atlas is written with row 0 at v = 0, matching DECA's UV assets, so
    // three.js must not flip it.
    texture.flipY = false;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    texture.anisotropy = renderer?.capabilities.getMaxAnisotropy() ?? 1;
    if (colorSpace) {
      texture.colorSpace = colorSpace as typeof THREE.SRGBColorSpace;
    }
    return texture;
  };

  /**
   * Per-vertex wrinkle damping for botox + soft SSS wrap so skin is not plastic.
   * Avoid lighting chunks that declare outgoingLight later (three r170+).
   */
  const installSkinShading = (
    material: InstanceType<typeof THREE.MeshPhysicalMaterial>,
    hasWrinkleDamp: boolean
  ) => {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
           attribute float wrinkleDamp;
           varying float vWrinkleDamp;`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           vWrinkleDamp = ${hasWrinkleDamp ? "wrinkleDamp" : "1.0"};`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
           varying float vWrinkleDamp;`
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#ifdef USE_NORMALMAP
             normalScale *= clamp(vWrinkleDamp, 0.0, 1.0);
           #endif
           #include <normal_fragment_maps>`
        )
        .replace(
          "#include <opaque_fragment>",
          `// Soft subsurface wrap: warm bleed into the terminator without repainting albedo.
           {
             vec3 viewDir = normalize( vViewPosition );
             float facing = clamp(dot(normal, viewDir), 0.0, 1.0);
             float wrap = pow(1.0 - facing, 1.35);
             outgoingLight += diffuseColor.rgb * vec3(0.52, 0.22, 0.14) * wrap * 0.22;
           }
           #include <opaque_fragment>`
        );
    };
    material.customProgramCacheKey = () =>
      `elviora-skin-sss-${hasWrinkleDamp ? "damp" : "flat"}`;
  };

  const createMaterial = (mesh: FaceMeshData) => {
    if (!mesh.texture) {
      return new THREE.MeshStandardMaterial({
        color: 0xd8d8e0,
        metalness: 0.1,
        roughness: 0.6,
        wireframe,
        side: THREE.DoubleSide
      });
    }

    // Skin: the atlas carries the photographic colour, the maps carry the
    // micro-relief. Roughness stays high and metalness zero so the shading
    // only sculpts the photo rather than repainting it.
    const material = new THREE.MeshPhysicalMaterial({
      map: makeUvTexture(mesh.texture, THREE.SRGBColorSpace),
      roughness: 0.68,
      metalness: 0,
      envMapIntensity: 0.28,
      clearcoat: 0.07,
      clearcoatRoughness: 0.52,
      sheen: 0.12,
      sheenRoughness: 0.86,
      sheenColor: new THREE.Color(0xf2ebe4),
      aoMapIntensity: 0.45,
      wireframe,
      // DoubleSide: preview→final winding flips have blanked FrontSide meshes.
      side: THREE.DoubleSide
    });

    if (mesh.normalMap) {
      material.normalMap = makeUvTexture(mesh.normalMap);
      material.normalScale = new THREE.Vector2(0.75, 0.75);
    }
    if (mesh.roughnessMap) {
      material.roughnessMap = makeUvTexture(mesh.roughnessMap);
    }
    if (mesh.aoMap) {
      material.aoMap = makeUvTexture(mesh.aoMap);
    }

    installSkinShading(material, Boolean(mesh.wrinkleDamp));
    return material;
  };

  /** Sample atlas luminance at UV so dark scalp regions can get a volume shell. */
  const readAtlasLumaGrid = (
    source: NonNullable<FaceMeshData["texture"]>
  ): { data: Uint8ClampedArray; width: number; height: number } | null => {
    const w =
      "width" in source && typeof source.width === "number" ? source.width : 0;
    const h =
      "height" in source && typeof source.height === "number"
        ? source.height
        : 0;
    if (w < 2 || h < 2) {
      return null;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(w, 256);
    canvas.height = Math.min(h, 256);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.drawImage(source as CanvasImageSource, 0, 0, canvas.width, canvas.height);
    return {
      data: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      width: canvas.width,
      height: canvas.height
    };
  };

  const lumaAtUv = (
    atlas: { data: Uint8ClampedArray; width: number; height: number },
    u: number,
    v: number
  ): number => {
    const x = Math.min(
      atlas.width - 1,
      Math.max(0, Math.floor((((u % 1) + 1) % 1) * atlas.width))
    );
    // Atlas v=0 at bottom matches flipY=false sampling.
    const y = Math.min(
      atlas.height - 1,
      Math.max(0, Math.floor((1 - (((v % 1) + 1) % 1)) * atlas.height))
    );
    const i = (y * atlas.width + x) * 4;
    return (
      (atlas.data[i] * 0.299 +
        atlas.data[i + 1] * 0.587 +
        atlas.data[i + 2] * 0.114) /
      255
    );
  };

  /**
   * Per-vertex 0..1 "this is hair, not skin" weight. Hair is the part of the
   * upper head whose baked colour is clearly darker than the patient's own
   * mid-face skin tone, so the test is relative and works across skin tones.
   */
  const computeHairWeights = (
    mesh: FaceMeshData,
    baseGeometry: InstanceType<typeof THREE.BufferGeometry>,
    atlas: { data: Uint8ClampedArray; width: number; height: number }
  ): Float32Array | null => {
    const positions = baseGeometry.getAttribute("position");
    if (!(positions instanceof THREE.BufferAttribute)) {
      return null;
    }

    const count = positions.count;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < count; i += 1) {
      const y = positions.getY(i);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const height = Math.max(0.01, maxY - minY);
    const scalpFloor = maxY - height * 0.45;

    const cheekLumas: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const y = positions.getY(i);
      if (y > minY + height * 0.34 && y < minY + height * 0.62) {
        cheekLumas.push(
          lumaAtUv(atlas, mesh.uvs[i * 2] ?? 0, mesh.uvs[i * 2 + 1] ?? 0)
        );
      }
    }
    if (cheekLumas.length < 16) {
      return null;
    }
    cheekLumas.sort((a, b) => a - b);
    const skinLuma = cheekLumas[Math.floor(cheekLumas.length / 2)];
    if (skinLuma <= 0.05) {
      return null;
    }

    const weights = new Float32Array(count);
    let hairVerts = 0;
    for (let i = 0; i < count; i += 1) {
      const y = positions.getY(i);
      if (y < scalpFloor) {
        continue;
      }
      const luma = lumaAtUv(
        atlas,
        mesh.uvs[i * 2] ?? 0,
        mesh.uvs[i * 2 + 1] ?? 0
      );
      const darkness = (skinLuma * 0.82 - luma) / (skinLuma * 0.4);
      // Fade in above the hairline so the shell never steps onto the forehead.
      const rise = (y - scalpFloor) / (height * 0.1);
      const weight =
        Math.min(1, Math.max(0, darkness)) * Math.min(1, Math.max(0, rise));
      weights[i] = weight;
      if (weight > 0.35) {
        hairVerts += 1;
      }
    }

    if (hairVerts < count * 0.03) {
      return null;
    }

    // One neighbour-average pass: raw per-texel classification is speckled and
    // speckle turns into spikes once the shells are displaced.
    const smoothed = new Float32Array(count);
    const totals = new Float32Array(count);
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const a = mesh.indices[t];
      const b = mesh.indices[t + 1];
      const c = mesh.indices[t + 2];
      const mean = (weights[a] + weights[b] + weights[c]) / 3;
      smoothed[a] += mean;
      smoothed[b] += mean;
      smoothed[c] += mean;
      totals[a] += 1;
      totals[b] += 1;
      totals[c] += 1;
    }
    for (let i = 0; i < count; i += 1) {
      if (totals[i] > 0) {
        smoothed[i] = smoothed[i] / totals[i];
      }
    }
    return smoothed;
  };

  /** Vertical streak mask that turns each shell layer into strands, not fuzz. */
  const createStrandAlphaTexture = () => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return null;
    }
    const image = ctx.createImageData(size, size);
    for (let x = 0; x < size; x += 1) {
      const density = Math.random();
      const phase = Math.random() * Math.PI * 2;
      const widthJitter = 0.55 + Math.random() * 0.45;
      for (let y = 0; y < size; y += 1) {
        const ripple = 0.55 + 0.45 * Math.sin(y * 0.32 + phase);
        const clump = 0.75 + 0.25 * Math.sin(x * 0.4 + y * 0.05);
        const value = Math.round(
          255 * density * ripple * widthJitter * clump
        );
        const i = (y * size + x) * 4;
        image.data[i] = value;
        image.data[i + 1] = value;
        image.data[i + 2] = value;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(22, 18);
    return texture;
  };

  /**
   * FLAME has no hair geometry — hair arrives painted flat onto the scalp.
   * Stacking a few alpha-cut shells above the hair region gives it silhouette
   * depth. Every layer samples the same baked atlas, so this adds volume
   * without inventing any colour that is not in the capture.
   */
  const buildHairShells = (
    mesh: FaceMeshData,
    baseGeometry: InstanceType<typeof THREE.BufferGeometry>
  ): InstanceType<typeof THREE.Object3D> | null => {
    if (!mesh.texture || !mesh.uvs || mesh.uvs.length < 2) {
      return null;
    }

    const atlas = readAtlasLumaGrid(mesh.texture);
    if (!atlas) {
      return null;
    }

    const positions = baseGeometry.getAttribute("position");
    const normals = baseGeometry.getAttribute("normal");
    if (
      !(positions instanceof THREE.BufferAttribute) ||
      !(normals instanceof THREE.BufferAttribute)
    ) {
      return null;
    }

    const weights = computeHairWeights(mesh, baseGeometry, atlas);
    if (!weights) {
      return null;
    }

    const hairIndices: number[] = [];
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const a = mesh.indices[t];
      const b = mesh.indices[t + 1];
      const c = mesh.indices[t + 2];
      if ((weights[a] + weights[b] + weights[c]) / 3 > 0.28) {
        hairIndices.push(a, b, c);
      }
    }
    // #region agent log
    {
      let maxW = 0;
      let above = 0;
      for (let i = 0; i < weights.length; i += 1) {
        if (weights[i] > maxW) maxW = weights[i];
        if (weights[i] > 0.35) above += 1;
      }
      void import("@/lib/agent-debug-log").then(({ agentDebugLog }) =>
        agentDebugLog({
          hypothesisId: "F",
          location: "ThreeSceneManager.ts:buildHairShells",
          message: "hair shell classification",
          data: {
            vertexCount: positions.count,
            hairTriangles: hairIndices.length / 3,
            totalTriangles: mesh.indices.length / 3,
            maxHairWeight: Number(maxW.toFixed(3)),
            vertsAbove035: above,
            willBuildShells: hairIndices.length >= 90
          }
        })
      );
    }
    // #endregion
    if (hairIndices.length < 90) {
      return null;
    }

    const box = new THREE.Box3().setFromBufferAttribute(
      positions as InstanceType<typeof THREE.BufferAttribute>
    );
    const headHeight = Math.max(0.01, box.max.y - box.min.y);
    const thickness = headHeight * 0.032;
    const strandAlpha = createStrandAlphaTexture();
    const layers = 4;
    const group = new THREE.Group();
    group.name = "hair";
    const count = positions.count;
    const index = new Uint32Array(hairIndices);

    for (let layer = 1; layer <= layers; layer += 1) {
      const t = layer / layers;
      const shellPos = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        const push = thickness * Math.pow(t, 0.75) * weights[i];
        shellPos[i * 3] = positions.getX(i) + normals.getX(i) * push;
        shellPos[i * 3 + 1] = positions.getY(i) + normals.getY(i) * push;
        shellPos[i * 3 + 2] = positions.getZ(i) + normals.getZ(i) * push;
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(shellPos, 3));
      geometry.setAttribute("uv", new THREE.BufferAttribute(mesh.uvs.slice(), 2));
      geometry.setIndex(new THREE.BufferAttribute(index.slice(), 1));
      geometry.computeVertexNormals();

      const material = new THREE.MeshStandardMaterial({
        map: makeUvTexture(mesh.texture, THREE.SRGBColorSpace),
        color: new THREE.Color().setScalar(0.68 + 0.32 * t),
        roughness: 0.55,
        metalness: 0,
        envMapIntensity: 0.32,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      });
      if (strandAlpha) {
        material.alphaMap = strandAlpha.clone();
        material.alphaMap.repeat.set(18 + layer, 14 + layer);
        material.alphaMap.needsUpdate = true;
        material.alphaTest = 0.22 + 0.08 * layer;
      }

      const shell = new THREE.Mesh(geometry, material);
      shell.renderOrder = layer;
      group.add(shell);
    }

    return group;
  };

  const buildMeshObject = (mesh: FaceMeshData) => {
    const geometry = buildMeshFromData(mesh);
    const material = createMaterial(mesh);
    const face = new THREE.Mesh(geometry, material);
    face.name = "face";

    const group = new THREE.Group();
    group.name = "faceRoot";
    group.add(face);

    const hair = buildHairShells(mesh, geometry);
    if (hair) {
      group.add(hair);
    }
    // Eye spheres were removed: heuristic anchors read as floating white balls
    // and fought the painted atlas eyes. Keep iris detail in the bake for now.

    return group;
  };

  const faceMeshFromObject = (
    object: InstanceType<typeof THREE.Object3D> | null
  ): InstanceType<typeof THREE.Mesh> | null => {
    if (!object) {
      return null;
    }
    if (object instanceof THREE.Mesh) {
      return object;
    }
    let named: InstanceType<typeof THREE.Mesh> | null = null;
    let fallback: InstanceType<typeof THREE.Mesh> | null = null;
    object.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) {
        return;
      }
      if (node.name === "face") {
        named = node;
        return;
      }
      fallback ??= node;
    });
    return named ?? fallback;
  };

  const probeCenterLooksBlank = (): boolean => {
    if (!renderer || !scene || !camera) {
      return false;
    }
    try {
      const bw = Math.max(2, Math.floor(renderer.domElement.width / 4));
      const bh = Math.max(2, Math.floor(renderer.domElement.height / 4));
      const rt = new THREE.WebGLRenderTarget(bw, bh);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      const px = new Uint8Array(4);
      renderer.readRenderTargetPixels(
        rt,
        Math.floor(bw / 2),
        Math.floor(bh / 2),
        1,
        1,
        px
      );
      renderer.setRenderTarget(prev);
      rt.dispose();
      const br = (SCENE_BG >> 16) & 0xff;
      const bg = (SCENE_BG >> 8) & 0xff;
      const bb = SCENE_BG & 0xff;
      return (
        Math.abs(px[0] - br) <= 8 &&
        Math.abs(px[1] - bg) <= 8 &&
        Math.abs(px[2] - bb) <= 8
      );
    } catch {
      return false;
    }
  };

  const recoverVisibleFace = () => {
    const face = faceMeshFromObject(meshObject);
    if (!face) {
      return;
    }
    const material = face.material as InstanceType<
      typeof THREE.MeshStandardMaterial
    >;
    // First try: both sides (handles inverted winding after preview→final).
    material.side = THREE.DoubleSide;
    material.needsUpdate = true;
    if (!probeCenterLooksBlank()) {
      return;
    }
    // Second try: flip normals / reverse index winding.
    const geometry = face.geometry;
    const index = geometry.getIndex();
    if (index) {
      const arr = index.array as Uint16Array | Uint32Array;
      for (let i = 0; i + 2 < arr.length; i += 3) {
        const b = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = b;
      }
      index.needsUpdate = true;
    }
    geometry.computeVertexNormals();
    material.side = THREE.DoubleSide;
    material.needsUpdate = true;
    fitCameraToMesh(meshObject!);
  };

  const disposeMeshObject = () => {
    if (!meshObject) {
      return;
    }

    scene?.remove(meshObject);

    const disposeObject = (object: InstanceType<typeof THREE.Object3D>) => {
      const maybeMesh = object as InstanceType<typeof THREE.Mesh>;
      if (maybeMesh.geometry) {
        maybeMesh.geometry.dispose();
      }
      const material = maybeMesh.material;
      if (Array.isArray(material)) {
        material.forEach((item) => item.dispose());
      } else if (material) {
        const standardMaterial = material as InstanceType<
          typeof THREE.MeshStandardMaterial
        >;
        [
          standardMaterial.map,
          standardMaterial.normalMap,
          standardMaterial.roughnessMap,
          standardMaterial.aoMap,
          standardMaterial.alphaMap
        ].forEach((texture) => texture?.dispose());
        standardMaterial.dispose();
      }
      object.children.slice().forEach((child) => {
        disposeObject(child);
        object.remove(child);
      });
    };

    disposeObject(meshObject);
    meshObject = null;
    meshTextureKey = null;
  };

  const setupComposer = (width: number, height: number) => {
    if (!renderer || !scene || !camera) {
      return;
    }
    // Soft bloom only — SSAO was crushing the final head (esp. with hair shells)
    // into the background after preview→quality.
    composer?.dispose();
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.08,
      0.6,
      0.92
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  };

  const renderLoop = () => {
    if (!renderer || !scene || !camera) {
      return;
    }

    controls?.update();
    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
    animationId = requestAnimationFrame(renderLoop);
  };

  const applyMesh = (mesh: FaceMeshData | null) => {
    if (!scene) {
      return;
    }

    disposeMeshObject();
    try {
      if (mesh) {
        meshObject = buildMeshObject(mesh);
        meshTextureKey = textureKey(mesh);
      } else {
        meshObject = createPlaceholder();
        meshTextureKey = null;
      }
      scene.add(meshObject);

      if (mesh && meshObject) {
        fitCameraToMesh(meshObject);
        if (probeCenterLooksBlank()) {
          recoverVisibleFace();
        }
      }
    } catch (error) {
      meshObject = createPlaceholder();
      meshTextureKey = null;
      scene.add(meshObject);
      console.error("[ThreeSceneManager] failed to apply face mesh", error);
    }
  };

  return {
    mount(target) {
      container = target;
      const rect = container.getBoundingClientRect();
      const width = Math.max(rect.width, container.clientWidth, 320);
      const height = Math.max(rect.height, container.clientHeight, 240);

      scene = new THREE.Scene();
      scene.background = new THREE.Color(SCENE_BG);

      camera = createCamera(width, height);
      camera.position.set(0, 0, 3.2);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      // Soft ACES keeps highlight roll-off without crushing mid-face albedo.
      // Exposure > 1 compensates for the photographic atlas already being lit.
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.domElement.style.display = "block";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      container.appendChild(renderer.domElement);

      setupLighting(scene);
      applyEnvironment(hdriEnabled);
      meshObject = createPlaceholder();
      scene.add(meshObject);
      setupComposer(width, height);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = true;
      controls.minDistance = 0.8;
      controls.maxDistance = 6;
      controls.target.set(0, 0, 0);

      renderLoop();

      requestAnimationFrame(() => {
        if (!container || !renderer || !camera) {
          return;
        }

        const nextRect = container.getBoundingClientRect();
        const nextWidth = Math.max(nextRect.width, 320);
        const nextHeight = Math.max(nextRect.height, 240);
        renderer.setSize(nextWidth, nextHeight, false);

        if (camera instanceof THREE.PerspectiveCamera) {
          camera.aspect = nextWidth / nextHeight;
          camera.updateProjectionMatrix();
        }
      });
    },

    unmount() {
      if (animationId !== null) {
        cancelAnimationFrame(animationId);
        animationId = null;
      }

      controls?.dispose();
      controls = null;
      disposeMeshObject();
      composer?.dispose();
      composer = null;
      bloomPass = null;
      environmentMap?.dispose();
      environmentMap = null;
      pmremGenerator?.dispose();
      pmremGenerator = null;
      renderer?.dispose();
      renderer?.domElement.remove();
      renderer = null;
      scene = null;
      camera = null;
      container = null;
    },

    resize(width, height) {
      if (!renderer || !camera) {
        return;
      }

      renderer.setSize(width, height);
      composer?.setSize(width, height);
      bloomPass?.resolution.set(width, height);

      if (camera instanceof THREE.PerspectiveCamera) {
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      } else if (camera instanceof THREE.OrthographicCamera) {
        const aspect = width / height;
        const frustum = 2.2;
        camera.left = (-frustum * aspect) / 2;
        camera.right = (frustum * aspect) / 2;
        camera.top = frustum / 2;
        camera.bottom = -frustum / 2;
        camera.updateProjectionMatrix();
      }
    },

    setMesh(mesh) {
      applyMesh(mesh);
    },

    updateMesh(mesh) {
      if (!scene) {
        return;
      }

      const nextTextureKey = textureKey(mesh);
      const nextVertCount = mesh.vertices.length / 3;
      const faceMesh = faceMeshFromObject(meshObject);
      const existingCount = faceMesh
        ? faceMesh.geometry.getAttribute("position")?.count ?? 0
        : 0;
      const existingIndexCount = faceMesh
        ? faceMesh.geometry.getIndex()?.count ?? 0
        : 0;
      // Preview → final often changes topology; copying into a smaller/larger
      // buffer left a blank viewport after reconstruction completed.
      const rebuild =
        !faceMesh ||
        meshTextureKey !== nextTextureKey ||
        existingCount !== nextVertCount ||
        existingIndexCount !== mesh.indices.length;

      let maxDelta = 0;
      const existing = faceMesh?.geometry.getAttribute("position");
      if (existing && existing.count === nextVertCount) {
        const arr = existing.array as Float32Array;
        const n = Math.min(arr.length, mesh.vertices.length);
        for (let i = 0; i < n; i += 1) {
          const d = Math.abs(arr[i] - mesh.vertices[i]);
          if (d > maxDelta) maxDelta = d;
        }
      }
      const hairChildren =
        meshObject && !(meshObject instanceof THREE.Mesh)
          ? meshObject.children.length
          : 0;

      // #region agent log
      void import("@/lib/agent-debug-log").then(({ agentDebugLog }) =>
        agentDebugLog({
          hypothesisId: "E",
          location: "ThreeSceneManager.ts:updateMesh",
          message: "incoming mesh update",
          data: {
            rebuild,
            nextVertCount,
            existingCount,
            existingIndexCount,
            incomingIndexLen: mesh.indices.length,
            textureKeyChanged: meshTextureKey !== nextTextureKey,
            maxIncomingVertexDelta: Number(maxDelta.toFixed(6)),
            meshObjectIsGroup: Boolean(
              meshObject && !(meshObject instanceof THREE.Mesh)
            ),
            groupChildren: hairChildren,
            rebuildForHelpers: !rebuild && hairChildren > 0 && maxDelta > 1e-7
          },
          runId: "post-fix"
        })
      );
      // #endregion

      // Hair shells and eye helpers are built from rest verts. When the face
      // deforms (fillers/botox), rebuild the whole group so helpers track.
      if (!rebuild && hairChildren > 0 && maxDelta > 1e-7) {
        applyMesh(mesh);
        return;
      }

      if (rebuild) {
        applyMesh(mesh);
        return;
      }

      const position = faceMesh.geometry.getAttribute("position");
      if (position instanceof THREE.BufferAttribute) {
        position.copyArray(mesh.vertices);
        position.needsUpdate = true;
      }

      const damp = faceMesh.geometry.getAttribute("wrinkleDamp");
      if (damp instanceof THREE.BufferAttribute) {
        // Absent means undamped, so removing a botox procedure has to restore
        // the creases rather than leave the last values in place.
        damp.copyArray(
          mesh.wrinkleDamp ?? new Float32Array(damp.count).fill(1)
        );
        damp.needsUpdate = true;
      }

      faceMesh.geometry.computeVertexNormals();
      faceMesh.geometry.computeBoundingSphere();
      faceMesh.geometry.attributes.position.needsUpdate = true;
    },

    setRegionHighlight(weights) {
      const faceMesh = faceMeshFromObject(meshObject);
      if (!faceMesh) {
        return;
      }

      const geometry = faceMesh.geometry;
      const vertexCount = geometry.getAttribute("position")?.count ?? 0;
      if (vertexCount === 0) {
        return;
      }

      let colors = geometry.getAttribute("color");
      if (!(colors instanceof THREE.BufferAttribute) || colors.count !== vertexCount) {
        const filled = new Float32Array(vertexCount * 3);
        filled.fill(1);
        colors = new THREE.BufferAttribute(filled, 3);
        geometry.setAttribute("color", colors);
      }

      const array = colors.array as Float32Array;
      for (let i = 0; i < vertexCount; i += 1) {
        const w = weights ? Math.min(1, Math.max(0, weights[i] ?? 0)) : 0;
        // Soft gold tint over skin albedo when a region is selected.
        array[i * 3] = 1;
        array[i * 3 + 1] = 1 - w * 0.18;
        array[i * 3 + 2] = 1 - w * 0.42;
      }
      colors.needsUpdate = true;

      const material = faceMesh.material;
      if (material && !Array.isArray(material)) {
        const standard = material as InstanceType<typeof THREE.MeshStandardMaterial>;
        standard.vertexColors = Boolean(weights);
        standard.needsUpdate = true;
      }
    },

    setPlaceholderMesh() {
      if (!scene) {
        return;
      }

      disposeMeshObject();
      meshObject = createPlaceholder();
      scene.add(meshObject);
    },

    setWireframe(enabled) {
      wireframe = enabled;
      const applyWireframe = (object: InstanceType<typeof THREE.Object3D>) => {
        const maybeMesh = object as InstanceType<typeof THREE.Mesh>;
        const material = maybeMesh.material;
        if (material && !Array.isArray(material) && "wireframe" in material) {
          (material as { wireframe: boolean; needsUpdate: boolean }).wireframe =
            enabled;
          (
            material as { wireframe: boolean; needsUpdate: boolean }
          ).needsUpdate = true;
        }
        object.children.forEach(applyWireframe);
      };
      if (meshObject) {
        applyWireframe(meshObject);
      }
    },

    setProjection(nextProjection) {
      if (!scene || !container || !renderer) {
        projection = nextProjection;
        return;
      }

      projection = nextProjection;
      const width = container.clientWidth;
      const height = container.clientHeight;
      const position = camera?.position.clone() ?? new THREE.Vector3(0, 0, 3.2);

      controls?.dispose();
      camera = createCamera(width, height);
      camera.position.copy(position);
      camera.lookAt(0, 0, 0);
      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
    },

    setHdriEnabled(enabled) {
      hdriEnabled = enabled;
      applyEnvironment(enabled);
    },

    orbit(deltaX, deltaY) {
      if (!controls) {
        return;
      }

      const offset = controls.target.clone().sub(camera!.position);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta -= deltaX * 0.005;
      spherical.phi -= deltaY * 0.005;
      spherical.phi = Math.max(0.1, Math.min(Math.PI - 0.1, spherical.phi));
      offset.setFromSpherical(spherical);
      camera!.position.copy(controls.target).sub(offset);
      controls.update();
    },

    pan(deltaX, deltaY) {
      if (!controls || !camera) {
        return;
      }

      const panOffset = new THREE.Vector3();
      const direction = new THREE.Vector3();
      camera.getWorldDirection(direction);
      direction.cross(camera.up).normalize();
      panOffset
        .addScaledVector(direction, -deltaX * 0.002)
        .addScaledVector(camera.up, deltaY * 0.002);
      camera.position.add(panOffset);
      controls.target.add(panOffset);
      controls.update();
    },

    zoom(delta) {
      if (!camera) {
        return;
      }

      const scale = delta > 0 ? 0.9 : 1.1;
      camera.position.multiplyScalar(scale);
    },

    resetCamera() {
      if (!camera || !meshObject) {
        return;
      }

      fitCameraToMesh(meshObject);
    },

    setCameraPreset(preset) {
      if (!camera || !meshObject) {
        return;
      }

      const box = new THREE.Box3().setFromObject(meshObject);
      const center = new THREE.Vector3(0, 0, 0);
      const size = new THREE.Vector3();
      if (!box.isEmpty()) {
        box.getCenter(center);
        box.getSize(size);
      }

      const radius = Math.max(size.x, size.y, size.z, 0.5) * 1.8;

      const presets: Record<
        "front" | "left_profile" | "right_profile" | "default",
        [number, number, number]
      > = {
        default: [center.x, center.y, center.z + radius],
        front: [center.x, center.y, center.z + radius],
        left_profile: [center.x + radius, center.y + 0.02, center.z + 0.15],
        right_profile: [center.x - radius, center.y + 0.02, center.z + 0.15]
      };

      const [x, y, z] = presets[preset];
      camera.position.set(x, y, z);
      controls?.target.copy(center);
      camera.lookAt(center);
      controls?.update();
    },

    render() {
      if (!renderer || !scene || !camera) {
        return;
      }

      controls?.update();
      renderer.render(scene, camera);
    },

    dispose() {
      if (animationId !== null) {
        cancelAnimationFrame(animationId);
        animationId = null;
      }

      controls?.dispose();
      controls = null;
      disposeMeshObject();
      environmentMap?.dispose();
      environmentMap = null;
      pmremGenerator?.dispose();
      pmremGenerator = null;
      renderer?.dispose();
      renderer?.domElement.remove();
      renderer = null;
      scene = null;
      camera = null;
      container = null;
    }
  };
}
