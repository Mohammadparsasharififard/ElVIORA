import { computeBoundingBox } from "./landmark-utils";
import type { FaceDetectionResult, FaceLandmark } from "./types";

type FaceLandmarkerInstance = {
  detect: (image: HTMLImageElement | HTMLCanvasElement) => {
    faceLandmarks?: Array<Array<{ x: number; y: number; z: number }>>;
    facialTransformationMatrixes?: Array<{ data: number[] }>;
  };
  close: () => void;
};

/** Served from public/mediapipe (see scripts/ensure-mediapipe-assets.js). */
const MEDIAPIPE_WASM_ROOT = "/mediapipe/wasm";
const MEDIAPIPE_MODEL_PATH = "/mediapipe/face_landmarker.task";

let landmarkerPromise: Promise<FaceLandmarkerInstance> | null = null;

async function createFaceLandmarker(): Promise<FaceLandmarkerInstance> {
  const { FaceLandmarker, FilesetResolver } = await import(
    "@mediapipe/tasks-vision"
  );

  const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT);

  const options = {
    runningMode: "IMAGE" as const,
    numFaces: 1,
    outputFacialTransformationMatrixes: true
  };

  try {
    return await FaceLandmarker.createFromOptions(vision, {
      ...options,
      baseOptions: {
        modelAssetPath: MEDIAPIPE_MODEL_PATH,
        delegate: "GPU"
      }
    });
  } catch {
    // Some GPUs / drivers reject the GPU delegate; CPU still works locally.
    return FaceLandmarker.createFromOptions(vision, {
      ...options,
      baseOptions: {
        modelAssetPath: MEDIAPIPE_MODEL_PATH,
        delegate: "CPU"
      }
    });
  }
}

async function getFaceLandmarker(): Promise<FaceLandmarkerInstance> {
  if (!landmarkerPromise) {
    landmarkerPromise = createFaceLandmarker().catch((error) => {
      landmarkerPromise = null;
      const detail =
        error instanceof Error ? error.message : "Face detector failed to load";
      if (/failed to fetch|networkerror|load failed/i.test(detail)) {
        throw new Error(
          "Face analysis assets failed to load from this app. Run `node scripts/ensure-mediapipe-assets.js`, keep the app on localhost, then refresh."
        );
      }
      throw error instanceof Error ? error : new Error(detail);
    });
  }

  return landmarkerPromise;
}

export interface FaceDetectionOptions {
  requireFrontFacing?: boolean;
}

export async function detectFaceLandmarks(
  image: HTMLImageElement | HTMLCanvasElement,
  options: FaceDetectionOptions = {}
): Promise<FaceDetectionResult> {
  const landmarker = await getFaceLandmarker();
  const result = landmarker.detect(image);
  const faceLandmarks = result.faceLandmarks?.[0];

  if (!faceLandmarks || faceLandmarks.length === 0) {
    throw new Error(
      options.requireFrontFacing
        ? "No face detected. Face the camera with your face fully visible."
        : "No face detected. Use a clear portrait with the face fully visible."
    );
  }

  const landmarks: FaceLandmark[] = faceLandmarks.map((point) => ({
    x: point.x,
    y: point.y,
    z: point.z
  }));

  const transformationMatrix =
    result.facialTransformationMatrixes?.[0]?.data ?? undefined;

  return {
    landmarks,
    boundingBox: computeBoundingBox(landmarks),
    confidence: 1,
    detectedAt: Date.now(),
    transformationMatrix
  };
}

export function resetFaceLandmarker() {
  landmarkerPromise = null;
}
