import type {
  FaceLandmark,
  FacialMeasurements
} from "@/features/analysis/types";
import type {
  FillerMeshParams,
  FillerRegionId
} from "@/features/procedures/fillers/types";

export interface FillerVolumeRange {
  minMl: number;
  maxMl: number;
  typicalMl: number;
}

export const FILLER_VOLUME_RANGES: Record<FillerRegionId, FillerVolumeRange> =
  {
    // Aligned to clinical aesthetics reference dosing (planning ranges).
    lip: { minMl: 0.4, maxMl: 1.0, typicalMl: 0.7 },
    cheek: { minMl: 0.5, maxMl: 2.0, typicalMl: 1.0 },
    malar: { minMl: 0.5, maxMl: 1.5, typicalMl: 0.8 },
    jaw: { minMl: 0.5, maxMl: 2.0, typicalMl: 1.0 },
    chin: { minMl: 0.5, maxMl: 2.0, typicalMl: 1.0 },
    nasolabial: { minMl: 0.3, maxMl: 1.2, typicalMl: 0.6 },
    marionette: { minMl: 0.2, maxMl: 0.8, typicalMl: 0.4 },
    "pre-jowl": { minMl: 0.4, maxMl: 1.2, typicalMl: 0.7 },
    temple: { minMl: 0.3, maxMl: 1.0, typicalMl: 0.5 },
    nose: { minMl: 0.05, maxMl: 0.4, typicalMl: 0.15 },
    "tear-trough": { minMl: 0.05, maxMl: 0.3, typicalMl: 0.1 }
  };

export interface FillerRecommendation {
  regionId: FillerRegionId;
  needed: boolean;
  volumeMl: number;
  amount: number;
  params: FillerMeshParams;
  rationale: string[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundMl(value: number): number {
  return Math.round(value * 10) / 10;
}

function mlToAmount(ml: number, range: FillerVolumeRange): number {
  if (ml <= 0) {
    return 0;
  }

  const normalized = (ml - range.minMl) / (range.maxMl - range.minMl);
  return clamp(Math.round(20 + normalized * 65), 15, 90);
}

function lipThicknessNormalized(landmarks: FaceLandmark[]): number {
  const upper = landmarks[13];
  const lower = landmarks[14];
  if (!upper || !lower) {
    return 0.04;
  }

  return Math.hypot(upper.x - lower.x, upper.y - lower.y);
}

export function recommendFiller(
  regionId: FillerRegionId,
  measurements: FacialMeasurements | null,
  landmarks: FaceLandmark[] | null
): FillerRecommendation {
  const range = FILLER_VOLUME_RANGES[regionId];
  let needed = true;
  let volumeMl = range.typicalMl;
  const rationale: string[] = [];

  let projection = 50;
  let width = 50;
  let softness = 62;
  let naturalness = 72;
  let blendRadius = 58;
  let symmetry = 100;
  let intensity = 52;

  if (!landmarks || landmarks.length === 0) {
    return {
      regionId,
      needed: false,
      volumeMl: 0,
      amount: 0,
      params: {
        projection,
        width,
        softness,
        naturalness,
        blendRadius,
        symmetry,
        intensity: 0
      },
      rationale: [
        "Face landmarks are required before a consultation recommendation can be generated."
      ]
    };
  }

  if (regionId === "lip") {
    const thickness = lipThicknessNormalized(landmarks);
    const arnettUpper = measurements?.clinical?.arnett.find(
      (item) => item.id === "upper_lip_length"
    );
    if (arnettUpper?.status === "short") {
      volumeMl = clamp(range.typicalMl * 1.15, range.minMl, range.maxMl);
      projection = 56;
      rationale.push(
        "Arnett-scaled upper lip length is shorter than mean — modest vermilion support may be discussed (course lip guidance: up to ~1 syringe)."
      );
    } else if (thickness < 0.035) {
      volumeMl = clamp(range.typicalMl * 1.2, range.minMl, range.maxMl);
      projection = 58;
      rationale.push(
        "Lip proportion appears thin — modest volume may improve definition during planning."
      );
    } else if (thickness > 0.065 || arnettUpper?.status === "long") {
      needed = false;
      volumeMl = 0;
      rationale.push(
        "Lip volume already appears balanced vs Arnett/proportion cues. Filler is not recommended for this consultation view."
      );
    } else {
      volumeMl = range.typicalMl;
      rationale.push(
        `Lip proportions are within a typical range. Course planning reference: ~${range.typicalMl} mL (up to ~1 syringe).`
      );
    }
  }

  if (regionId === "chin" || regionId === "jaw") {
    const lowerThird = measurements?.thirds.lower ?? 0.33;
    if (lowerThird >= 0.3 && lowerThird <= 0.36) {
      if (regionId === "chin") {
        needed = false;
        volumeMl = 0;
        rationale.push(
          "Lower-third proportions appear balanced. Chin filler is not indicated at this time."
        );
      } else {
        volumeMl = range.typicalMl * 0.7;
        rationale.push(
          "Jawline definition may be explored conservatively, but structural balance is already reasonable."
        );
      }
    } else if (lowerThird < 0.3) {
      volumeMl = clamp(range.typicalMl * 1.15, range.minMl, range.maxMl);
      projection = 56;
      rationale.push(
        "Lower-third proportion is shorter than ideal — subtle structural support may be discussed in consultation."
      );
    } else {
      volumeMl = range.typicalMl * 0.8;
      rationale.push(
        "Lower face proportions are within acceptable limits for optional refinement only."
      );
    }
  }

  if (regionId === "cheek") {
    const leftCheek = landmarks[50];
    const rightCheek = landmarks[280];
    if (leftCheek && rightCheek) {
      const midfaceWidth = Math.hypot(
        leftCheek.x - rightCheek.x,
        leftCheek.y - rightCheek.y
      );
      if (midfaceWidth > 0.42) {
        needed = false;
        volumeMl = 0;
        rationale.push(
          "Mid-face width appears adequate. Cheek filler is not recommended for this patient view."
        );
      } else if (midfaceWidth < 0.34) {
        volumeMl = clamp(range.typicalMl * 1.1, range.minMl, range.maxMl);
        width = 56;
        rationale.push(
          "Mid-face width suggests gentle cheek projection could be explored in planning."
        );
      } else {
        rationale.push(
          `Cheek contours are near typical range. Optional planning reference: ${range.typicalMl} mL.`
        );
      }
    }
  }

  if (regionId === "malar") {
    projection = 55;
    softness = 60;
    volumeMl = range.typicalMl;
    rationale.push(
      "Malar apex support enhances zygomatic prominence and midface contour projection."
    );
  }

  if (regionId === "nasolabial") {
    projection = 40;
    softness = 68;
    volumeMl = range.typicalMl;
    rationale.push(
      "Deep pyriform aperture and medial fold volume restoration to soften dynamic fold depth."
    );
  }

  if (regionId === "marionette") {
    projection = 35;
    softness = 70;
    volumeMl = range.typicalMl;
    rationale.push(
      "Melomental fold support restoring vertical perioral transition."
    );
  }

  if (regionId === "pre-jowl") {
    projection = 45;
    softness = 65;
    volumeMl = range.typicalMl;
    rationale.push(
      "Pre-jowl sulcus filler restores linear jawline continuity anterior to jowl descent."
    );
  }

  if (regionId === "temple") {
    const left = landmarks[54];
    const right = landmarks[284];
    if (left && right) {
      const templeWidth = Math.hypot(left.x - right.x, left.y - right.y);
      if (templeWidth > 0.88 && (measurements?.beautyScore ?? 0) > 78) {
        needed = false;
        volumeMl = 0;
        rationale.push(
          "Temple and upper-face proportions appear balanced. Temple filler is not indicated."
        );
      } else {
        rationale.push(
          "Temple hollowing may be assessed visually; conservative volume if clinically appropriate."
        );
      }
    }
  }

  if (regionId === "nose") {
    volumeMl = range.typicalMl * 0.85;
    softness = 70;
    intensity = 40;
    rationale.push(
      "Nasal filler planning should remain minimal and profile-specific — use as a conservative reference only."
    );
  }

  if (regionId === "tear-trough") {
    softness = 72;
    blendRadius = 65;
    intensity = 40;
    const underEyeLeft = landmarks[111];
    const underEyeRight = landmarks[340];
    if (underEyeLeft && underEyeRight) {
      const eyeSpan = Math.hypot(
        underEyeLeft.x - underEyeRight.x,
        underEyeLeft.y - underEyeRight.y
      );
      if (eyeSpan > 0.38 && (measurements?.symmetry.score ?? 0) > 85) {
        needed = false;
        volumeMl = 0;
        rationale.push(
          "Under-eye region appears balanced on this view. Tear-trough filler is not recommended."
        );
      } else {
        rationale.push(
          "Tear-trough planning requires very conservative micro-layering if discussed."
        );
      }
    }
  }

  if (measurements) {
    if (measurements.symmetry.score < 82 && needed) {
      symmetry = clamp(Math.round(measurements.symmetry.score), 70, 98);
      rationale.push(
        "Facial symmetry supports conservative blending parameters."
      );
    }
  }

  if (!needed) {
    volumeMl = 0;
  } else {
    volumeMl = roundMl(clamp(volumeMl, range.minMl, range.maxMl));
    rationale.unshift(
      `Suggested planning volume: ${volumeMl} mL (typical range ${range.minMl}–${range.maxMl} mL).`
    );
  }

  return {
    regionId,
    needed,
    volumeMl,
    amount: needed ? mlToAmount(volumeMl, range) : 0,
    params: {
      projection,
      width,
      softness,
      naturalness,
      blendRadius,
      symmetry,
      intensity: needed ? intensity : 0
    },
    rationale
  };
}

export function recommendBotox(
  regionId: string,
  measurements: FacialMeasurements | null
): { needed: boolean; units: number; intensity: number; rationale: string[] } {
  const rationale: string[] = [];
  let needed = true;
  let units = 12;
  let intensity = 48;

  if (regionId === "forehead") {
    units = 14;
  } else if (regionId === "glabella") {
    units = 18;
  } else if (regionId === "crows-feet") {
    units = 10;
  }

  if (measurements && measurements.beautyScore > 85 && regionId === "forehead") {
    needed = false;
    units = 0;
    intensity = 0;
    rationale.push(
      "Forehead rhythm appears smooth on this view. Botox is not recommended for planning."
    );
  } else {
    rationale.push(
      `Consultation reference: ~${units} units for visualization only (not a prescription).`
    );
  }

  return { needed, units, intensity, rationale };
}
