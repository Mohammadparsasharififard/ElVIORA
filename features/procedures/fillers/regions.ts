import type { FillerRegionConfig, FillerRegionId } from "./types";

export const FILLER_REGIONS: Record<FillerRegionId, FillerRegionConfig> = {
  lip: {
    id: "lip",
    label: "Lip Fillers",
    landmarkIndices: [0, 13, 14, 17, 61, 78, 291, 308],
    radius: 0.09,
    maxDisplacement: 14,
    mode: "lip-volume"
  },
  jaw: {
    id: "jaw",
    label: "Jawline Fillers",
    landmarkIndices: [172, 136, 150, 176, 149, 400, 379, 378],
    radius: 0.1,
    maxDisplacement: 16,
    mode: "radial"
  },
  chin: {
    id: "chin",
    label: "Chin Fillers",
    landmarkIndices: [152, 175, 199, 200, 18],
    radius: 0.08,
    maxDisplacement: 14,
    mode: "vertical"
  },
  temple: {
    id: "temple",
    label: "Temple Fillers",
    landmarkIndices: [54, 103, 284, 332],
    radius: 0.07,
    maxDisplacement: 10,
    mode: "horizontal"
  },
  cheek: {
    id: "cheek",
    label: "Cheek Fillers",
    landmarkIndices: [50, 101, 116, 123, 280, 329, 345, 352],
    radius: 0.09,
    maxDisplacement: 13,
    mode: "radial"
  },
  nose: {
    id: "nose",
    label: "Nose Fillers",
    landmarkIndices: [4, 5, 6, 168, 197],
    radius: 0.06,
    maxDisplacement: 8,
    mode: "vertical"
  },
  "tear-trough": {
    id: "tear-trough",
    label: "Tear Trough Fillers",
    landmarkIndices: [111, 117, 118, 226, 340, 346, 347],
    radius: 0.055,
    maxDisplacement: 7,
    mode: "vertical"
  }
};

export const FILLER_REGION_LIST = Object.values(FILLER_REGIONS);
