import type { FaceMeshData, HeroCamera, TextureSource } from "../../core/types";
import { maxPixelDisplacement, projectMeshToPhoto } from "./project";

/**
 * Warps the patient's photograph using the 3D edit.
 *
 * The trick that makes this exact rather than approximate: triangles are
 * rasterized at their *deformed* pixel positions while carrying their *original*
 * pixel positions as a varying. So for an output pixel the shader already knows
 * precisely which source pixel moved there, and no iterative inversion of the
 * displacement field is needed.
 *
 * Pixels the edit did not move keep the original photo untouched, because
 * resampling even by zero would soften them.
 */

export interface PhotoWarpInput {
  photo: TextureSource;
  camera: HeroCamera;
  baseMesh: FaceMeshData;
  deformedMesh: FaceMeshData;
}

export interface PhotoWarpRenderer {
  render(input: PhotoWarpInput): HTMLCanvasElement | null;
  dispose(): void;
}

const VERTEX_SHADER = `
  attribute vec3 position;
  attribute vec2 sourceUv;
  attribute float displacement;

  uniform mat4 projectionMatrix;
  uniform mat4 modelViewMatrix;

  varying vec2 vSourceUv;
  varying float vDisplacement;

  void main() {
    vSourceUv = sourceUv;
    vDisplacement = displacement;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  uniform sampler2D photo;

  varying vec2 vSourceUv;
  varying float vDisplacement;

  void main() {
    vec4 sampled = texture2D(photo, vSourceUv);
    // Below about a third of a pixel the warp is invisible but the resample is
    // not, so leave those pixels to the untouched photo underneath.
    float alpha = smoothstep(0.35, 1.2, vDisplacement);
    gl_FragColor = vec4(sampled.rgb, alpha);
  }
`;

export async function createPhotoWarpRenderer(): Promise<PhotoWarpRenderer> {
  const THREE = await import("three");

  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, 1, -1e4, 1e4);

  let photoTexture: InstanceType<typeof THREE.Texture> | null = null;
  let photoSource: TextureSource | null = null;

  const backgroundGeometry = new THREE.BufferGeometry();
  const backgroundMaterial = new THREE.MeshBasicMaterial({
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const background = new THREE.Mesh(backgroundGeometry, backgroundMaterial);
  background.frustumCulled = false;
  scene.add(background);

  const warpGeometry = new THREE.BufferGeometry();
  const warpMaterial = new THREE.RawShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: { photo: { value: null } },
    transparent: true,
    depthTest: true,
    depthWrite: true,
    side: THREE.DoubleSide
  });
  const warpMesh = new THREE.Mesh(warpGeometry, warpMaterial);
  warpMesh.frustumCulled = false;
  scene.add(warpMesh);

  const setPhoto = (source: TextureSource, width: number, height: number) => {
    if (photoSource === source && photoTexture) {
      return;
    }
    photoTexture?.dispose();
    photoTexture = new THREE.Texture(source as HTMLImageElement);
    // Pixel coordinates run top-down, matching an unflipped texture.
    photoTexture.flipY = false;
    photoTexture.colorSpace = THREE.SRGBColorSpace;
    photoTexture.minFilter = THREE.LinearFilter;
    photoTexture.magFilter = THREE.LinearFilter;
    photoTexture.generateMipmaps = false;
    photoTexture.needsUpdate = true;
    photoSource = source;

    backgroundMaterial.map = photoTexture;
    backgroundMaterial.needsUpdate = true;
    warpMaterial.uniforms.photo.value = photoTexture;

    backgroundGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(
        new Float32Array([
          0, 0, -5000, width, 0, -5000, width, height, -5000, 0, height, -5000
        ]),
        3
      )
    );
    backgroundGeometry.setAttribute(
      "uv",
      new THREE.BufferAttribute(
        new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        2
      )
    );
    backgroundGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  };

  return {
    render(input) {
      const { photo, camera: heroCamera, baseMesh, deformedMesh } = input;
      const width = heroCamera.imageWidth;
      const height = heroCamera.imageHeight;
      if (!width || !height) {
        return null;
      }

      const base = projectMeshToPhoto(baseMesh, heroCamera);
      const deformed = projectMeshToPhoto(deformedMesh, heroCamera);
      if (maxPixelDisplacement(base, deformed) < 0.35) {
        return null;
      }

      if (canvas.width !== width || canvas.height !== height) {
        renderer.setSize(width, height, false);
      }
      camera.left = 0;
      camera.right = width;
      camera.top = 0;
      camera.bottom = height;
      camera.updateProjectionMatrix();

      setPhoto(photo, width, height);

      const vertexCount = deformedMesh.vertices.length / 3;
      const positions = new Float32Array(vertexCount * 3);
      const sourceUvs = new Float32Array(vertexCount * 2);
      const displacements = new Float32Array(vertexCount);

      // Depth is only used to resolve which surface is in front, so any
      // consistent scaling into the ortho frustum works.
      const depthScale = Math.max(width, height);

      for (let vertex = 0; vertex < vertexCount; vertex += 1) {
        const px = deformed.pixels[vertex * 2];
        const py = deformed.pixels[vertex * 2 + 1];
        positions[vertex * 3] = px;
        positions[vertex * 3 + 1] = py;
        positions[vertex * 3 + 2] = deformed.depth[vertex] * depthScale;

        const bx = base.pixels[vertex * 2];
        const by = base.pixels[vertex * 2 + 1];
        sourceUvs[vertex * 2] = bx / width;
        sourceUvs[vertex * 2 + 1] = by / height;
        displacements[vertex] = Math.hypot(px - bx, py - by);
      }

      warpGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(positions, 3)
      );
      warpGeometry.setAttribute(
        "sourceUv",
        new THREE.BufferAttribute(sourceUvs, 2)
      );
      warpGeometry.setAttribute(
        "displacement",
        new THREE.BufferAttribute(displacements, 1)
      );
      warpGeometry.setIndex(
        new THREE.BufferAttribute(Uint32Array.from(deformedMesh.indices), 1)
      );

      renderer.render(scene, camera);

      const output = document.createElement("canvas");
      output.width = width;
      output.height = height;
      const context = output.getContext("2d");
      if (!context) {
        return null;
      }
      try {
        context.drawImage(photo as CanvasImageSource, 0, 0, width, height);
      } catch {
        // if photo is not directly drawable, canvas still provides the rendered frame
      }
      context.drawImage(canvas, 0, 0);
      return output;
    },

    dispose() {
      photoTexture?.dispose();
      photoTexture = null;
      backgroundGeometry.dispose();
      backgroundMaterial.dispose();
      warpGeometry.dispose();
      warpMaterial.dispose();
      renderer.dispose();
    }
  };
}
