"use client";

import { useCallback, useEffect, useState } from "react";

import {
  listVideoInputDevices,
  readStoredCameraDeviceId,
  resolveInitialDeviceId,
  storeCameraDeviceId,
  type VideoInputDevice
} from "@/features/upload/camera-devices";

/**
 * Loads available cameras when `active` becomes true and keeps the chosen
 * deviceId in localStorage for the next session.
 */
export function useCameraDeviceSelection(active: boolean) {
  const [devices, setDevices] = useState<VideoInputDevice[]>([]);
  const [deviceId, setDeviceIdState] = useState<string | null>(null);
  const [devicesError, setDevicesError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!active) {
      setReady(false);
      return;
    }

    let cancelled = false;
    setReady(false);

    const load = async () => {
      try {
        const listed = await listVideoInputDevices();
        if (cancelled) {
          return;
        }
        setDevices(listed);
        setDevicesError(
          listed.length === 0
            ? "No cameras were found. Check Windows Camera / Phone Link Connected camera."
            : null
        );
        const preferred = readStoredCameraDeviceId();
        const resolved = resolveInitialDeviceId(listed, preferred);
        setDeviceIdState(resolved);
        if (resolved) {
          storeCameraDeviceId(resolved);
        }
      } catch {
        if (!cancelled) {
          setDevices([]);
          setDeviceIdState(null);
          setDevicesError(
            "Unable to list cameras. Allow camera permission and try again."
          );
        }
      } finally {
        if (!cancelled) {
          setReady(true);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [active]);

  const setDeviceId = useCallback((next: string) => {
    setDeviceIdState(next);
    storeCameraDeviceId(next);
  }, []);

  return {
    devices,
    deviceId,
    setDeviceId,
    devicesError,
    ready
  };
}
