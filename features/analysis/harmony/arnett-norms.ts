/**
 * Arnett soft-tissue cephalometric reference values
 * (from “Dermal Fillers for Facial Harmony” course materials —
 * Arnett Reference Values.pdf / Marianetti et al. 2016).
 *
 * Absolute mm values are scaled from the portrait using facial height
 * as the calibration ruler (Arnett mean facial height = 124.6 mm).
 */

export interface ArnettNorm {
  id: string;
  label: string;
  meanMm: number;
  sdMm: number;
  group: "heights" | "thickness" | "projection" | "harmony" | "angle";
}

export const ARNETT_NORMS: ArnettNorm[] = [
  { id: "upper_lip_length", label: "Upper lip length", meanMm: 21, sdMm: 1.9, group: "heights" },
  { id: "interlabial_gap", label: "Interlabial gap", meanMm: 3.3, sdMm: 1.3, group: "heights" },
  { id: "lower_lip_length", label: "Lower lip length", meanMm: 46.9, sdMm: 2.3, group: "heights" },
  { id: "lower_third", label: "Lower 1/3 of face", meanMm: 71.1, sdMm: 3.5, group: "heights" },
  { id: "facial_height", label: "Facial height", meanMm: 124.6, sdMm: 4.7, group: "heights" },
  { id: "upper_lip_thickness", label: "Upper lip thickness", meanMm: 12.6, sdMm: 1.8, group: "thickness" },
  { id: "lower_lip_thickness", label: "Lower lip thickness", meanMm: 13.6, sdMm: 1.4, group: "thickness" },
  { id: "nasal_projection", label: "Nasal projection", meanMm: 16, sdMm: 1.4, group: "projection" },
  { id: "nasolabial_angle", label: "Nasolabial angle", meanMm: 103.5, sdMm: 6.8, group: "angle" },
  { id: "facial_angle", label: "Facial angle", meanMm: 169.3, sdMm: 3.4, group: "angle" },
  { id: "forehead_to_chin", label: "Forehead to chin", meanMm: 5.9, sdMm: 2.3, group: "harmony" },
  { id: "subnasale_to_chin", label: "Subnasale to chin", meanMm: 3.2, sdMm: 1.9, group: "harmony" },
  { id: "lip_to_lip", label: "Lip to lip", meanMm: 1.8, sdMm: 1.0, group: "harmony" },
  { id: "lower_lip_to_chin", label: "Lower lip to chin", meanMm: 4.5, sdMm: 2.1, group: "harmony" }
];

export const ARNETT_FACIAL_HEIGHT_MEAN_MM = 124.6;

export type ArnettStatus = "within" | "short" | "long" | "unknown";

export interface ArnettComparison {
  id: string;
  label: string;
  measuredMm: number | null;
  meanMm: number;
  sdMm: number;
  /** How many SDs from the Arnett mean (signed). */
  zScore: number | null;
  status: ArnettStatus;
  note: string;
}

function statusFromZ(z: number | null): ArnettStatus {
  if (z == null || !Number.isFinite(z)) {
    return "unknown";
  }
  if (Math.abs(z) <= 1) {
    return "within";
  }
  return z < 0 ? "short" : "long";
}

function noteFor(status: ArnettStatus, label: string): string {
  if (status === "within") {
    return `${label} is within ~1 SD of Arnett mean (planning reference).`;
  }
  if (status === "short") {
    return `${label} reads shorter than Arnett mean — discuss support options in consultation.`;
  }
  if (status === "long") {
    return `${label} reads longer than Arnett mean — keep volume conservative.`;
  }
  return `${label} could not be estimated from this view.`;
}

export function compareToArnett(
  id: string,
  measuredMm: number | null
): ArnettComparison {
  const norm = ARNETT_NORMS.find((item) => item.id === id);
  if (!norm) {
    return {
      id,
      label: id,
      measuredMm,
      meanMm: 0,
      sdMm: 1,
      zScore: null,
      status: "unknown",
      note: "Unknown Arnett variable."
    };
  }

  const zScore =
    measuredMm == null || norm.sdMm <= 0
      ? null
      : (measuredMm - norm.meanMm) / norm.sdMm;
  const status = statusFromZ(zScore);

  return {
    id: norm.id,
    label: norm.label,
    measuredMm,
    meanMm: norm.meanMm,
    sdMm: norm.sdMm,
    zScore,
    status,
    note: noteFor(status, norm.label)
  };
}
