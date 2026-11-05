/**
 * Shared webcam selection for orbit / still capture.
 *
 * Phone Link "Connected camera" and third-party virtual cams show up as normal
 * videoinput devices — but only if we ask for a specific deviceId. facingMode
 * alone usually sticks to the laptop's built-in camera.
 */

const STORAGE_KEY = "elviora.cameraDeviceId";

export type VideoInputDevice = {
  deviceId: string;
  label: string;
};

export function readStoredCameraDeviceId(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

export function storeCameraDeviceId(deviceId: string | null): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (!deviceId) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, deviceId);
  } catch {
    // ignore quota / private mode
  }
}

function labelForDevice(device: MediaDeviceInfo, index: number): string {
  const raw = device.label?.trim();
  if (raw) {
    return raw;
  }
  return `Camera ${index + 1}`;
}

/**
 * Request a short-lived stream so labels are populated, then list cameras.
 */
export async function listVideoInputDevices(): Promise<VideoInputDevice[]> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices?.enumerateDevices
  ) {
    return [];
  }

  // Permission gate: without this, labels are often empty strings.
  let permissionStream: MediaStream | null = null;
  try {
    permissionStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false
    });
  } catch {
    // Caller may still have a prior grant; continue to enumerate.
  } finally {
    permissionStream?.getTracks().forEach((track) => track.stop());
  }

  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((device) => device.kind === "videoinput" && device.deviceId)
    .map((device, index) => ({
      deviceId: device.deviceId,
      label: labelForDevice(device, index)
    }));
}

export type OpenCameraOptions = {
  deviceId?: string | null;
  width?: number;
  height?: number;
};

/**
 * Open a camera stream. Prefers an explicit deviceId (Phone Link / virtual cam),
 * then falls back to facingMode user, then any video device.
 */
export async function openCameraStream(
  options: OpenCameraOptions = {}
): Promise<MediaStream> {
  const width = options.width ?? 1280;
  const height = options.height ?? 720;
  const deviceId = options.deviceId?.trim() || null;

  const attempts: MediaStreamConstraints[] = [];

  if (deviceId) {
    attempts.push({
      video: {
        deviceId: { exact: deviceId },
        width: { ideal: width },
        height: { ideal: height }
      },
      audio: false
    });
    attempts.push({
      video: {
        deviceId: { ideal: deviceId },
        width: { ideal: width },
        height: { ideal: height }
      },
      audio: false
    });
  }

  attempts.push({
    video: {
      facingMode: "user",
      width: { ideal: width },
      height: { ideal: height }
    },
    audio: false
  });

  attempts.push({
    video: {
      width: { ideal: width },
      height: { ideal: height }
    },
    audio: false
  });

  let lastError: unknown = null;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Unable to access any camera.");
}

export function resolveInitialDeviceId(
  devices: VideoInputDevice[],
  preferredId: string | null
): string | null {
  if (devices.length === 0) {
    return null;
  }
  if (preferredId && devices.some((device) => device.deviceId === preferredId)) {
    return preferredId;
  }
  return devices[0]?.deviceId ?? null;
}

/**
 * Heuristic for selfie / front cameras so the preview can be CSS-mirrored
 * without flipping recorded frames (MediaRecorder / canvas stay unmirrored).
 */
export function isFrontFacingCameraLabel(label: string | null | undefined): boolean {
  const text = (label ?? "").toLowerCase();
  if (!text) {
    return true;
  }
  if (
    /\b(back|rear|environment|world|outer)\b/.test(text) &&
    !/\b(front|user|face|selfie)\b/.test(text)
  ) {
    return false;
  }
  return (
    /\b(front|user|face|selfie|facetime|truedepth)\b/.test(text) ||
    /\b(iphone|android|phone|pixel|samsung|connected camera)\b/.test(text) ||
    !/\b(back|rear|environment)\b/.test(text)
  );
}

export function isFrontFacingDevice(
  devices: VideoInputDevice[],
  deviceId: string | null | undefined
): boolean {
  if (!deviceId) {
    return true;
  }
  const match = devices.find((device) => device.deviceId === deviceId);
  return isFrontFacingCameraLabel(match?.label);
}
