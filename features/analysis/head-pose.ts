import type { PortraitView } from "@/features/upload/types";

/**
 * Estimate head yaw in degrees from a MediaPipe 4x4 facial transformation matrix
 * (column-major). Matches the reconstruction server (`landmarks_mv.estimate_pose`):
 * positive yaw = nose toward image-right = subject turned to their own left
 * (left cheek receding; FLAME +X = subject left).
 */
export function estimateYawFromMatrix(matrix: Float32Array | number[]): number {
  if (matrix.length < 16) {
    return 0;
  }

  // Column-major: R00 = [0], R02 = [8]
  const r00 = matrix[0];
  const r02 = matrix[8];
  const yawRad = Math.atan2(r02, r00);
  return (yawRad * 180) / Math.PI;
}

export interface HeadPoseTarget {
  minYaw: number;
  maxYaw: number;
  label: string;
}

/**
 * Yaw bands use server convention: left profile = +yaw, right profile = −yaw.
 * Profiles extend toward ~±70° so ears/temples constrain the multi-view fit.
 */
export const HEAD_POSE_TARGETS: Record<PortraitView, HeadPoseTarget> = {
  front: { minYaw: -12, maxYaw: 12, label: "Face the camera directly (0°)" },
  left_oblique: {
    minYaw: 20,
    maxYaw: 42,
    label: "Turn slightly left toward ~35-45° oblique view"
  },
  right_oblique: {
    minYaw: -42,
    maxYaw: -20,
    label: "Turn slightly right toward ~35-45° oblique view"
  },
  left_profile: {
    minYaw: 45,
    maxYaw: 82,
    label: "Turn left until full profile (ear and temple clear)"
  },
  right_profile: {
    minYaw: -82,
    maxYaw: -45,
    label: "Turn right until full profile (ear and temple clear)"
  }
};

/** Server yaw buckets used for orbit frame selection (degrees). */
export const ORBIT_YAW_BUCKETS = [-70, -45, -22, 0, 22, 45, 70] as const;

export function nearestYawBucket(yaw: number): (typeof ORBIT_YAW_BUCKETS)[number] {
  let best: (typeof ORBIT_YAW_BUCKETS)[number] = ORBIT_YAW_BUCKETS[3];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const bucket of ORBIT_YAW_BUCKETS) {
    const dist = Math.abs(yaw - bucket);
    if (dist < bestDist) {
      bestDist = dist;
      best = bucket;
    }
  }
  return best;
}

export function isYawInTarget(yaw: number, view: PortraitView): boolean {
  const target = HEAD_POSE_TARGETS[view];
  return yaw >= target.minYaw && yaw <= target.maxYaw;
}

export function headPoseHint(yaw: number, view: PortraitView): string {
  const target = HEAD_POSE_TARGETS[view];

  if (isYawInTarget(yaw, view)) {
    return "Hold still — ready to capture";
  }

  if (view === "front") {
    // +yaw = turned left; too positive means turn right back toward camera
    if (yaw > target.maxYaw) {
      return "Turn slightly to your right";
    }
    return "Turn slightly to your left";
  }

  if (view === "left_profile") {
    // Need more +yaw (further left)
    if (yaw < target.minYaw) {
      return "Turn more to your left — show ear and temple";
    }
    return "Turn back toward the camera";
  }

  // right_profile: need more −yaw (further right)
  if (yaw > target.maxYaw) {
    return "Turn more to your right — show ear and temple";
  }
  return "Turn back toward the camera";
}
