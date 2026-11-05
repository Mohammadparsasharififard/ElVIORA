"use client";

import { cn } from "@/lib/cn";
import type { VideoInputDevice } from "@/features/upload/camera-devices";

interface CameraDeviceSelectProps {
  devices: VideoInputDevice[];
  value: string | null;
  disabled?: boolean;
  onChange: (deviceId: string) => void;
  className?: string;
}

export function CameraDeviceSelect({
  devices,
  value,
  disabled = false,
  onChange,
  className
}: CameraDeviceSelectProps) {
  if (devices.length === 0) {
    return (
      <p className={cn("text-[11px] text-muted-foreground", className)}>
        No cameras found yet. Allow camera permission, then reopen this dialog.
      </p>
    );
  }

  return (
    <div className={cn("space-y-1", className)}>
      <label
        htmlFor="elviora-camera-device"
        className="block text-[11px] font-medium text-foreground"
      >
        Camera
      </label>
      <select
        id="elviora-camera-device"
        value={value ?? devices[0]?.deviceId ?? ""}
        disabled={disabled || devices.length < 1}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-md border border-border bg-panel-elevated px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
      >
        {devices.map((device) => (
          <option key={device.deviceId} value={device.deviceId}>
            {device.label}
          </option>
        ))}
      </select>
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        If using Phone Link Connected camera (Android) or a virtual webcam
        (Iriun / DroidCam / Camo), pick your phone&apos;s camera here.
      </p>
    </div>
  );
}
