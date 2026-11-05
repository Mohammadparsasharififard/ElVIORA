/**
 * Normative values & decision rules from Chapter 5 —
 * “Facial Analysis for Dermal Filler Injections” (book pp. 53–94).
 *
 * Consultation planning references only — not diagnoses or guaranteed outcomes.
 */

export const CHAPTER5_WIDTH_NORMS = {
  bizygomaticWomenMm: { mean: 119.2, sd: 4.9 },
  bizygomaticMenMm: { mean: 127.5, sd: 5.9 },
  bigonialWomenMm: { mean: 89.3, sd: 5.7 },
  bigonialMenMm: { mean: 97.7, sd: 6.3 },
  interpupillaryMm: { mean: 60, sd: 3 },
  interalarWomenMm: { mean: 31.6, sd: 2.5 },
  interalarFradeaniMm: { min: 34, max: 36 },
  commissureWomenMm: { mean: 45.7, sd: 2.77 },
  commissureMenMm: { mean: 50, sd: 3 },
  /** Each facial third often cited ~55–65 mm. */
  thirdHeightMm: { min: 55, max: 65 },
  upperLipSnStMm: { min: 19, max: 22 },
  lowerLipChinStMeMm: { min: 38, max: 44 }
} as const;

/** Target ratios from Ch.5 (prefer cohort Go ≈ Zy − 11%). */
export const CHAPTER5_RATIOS = {
  /** Ideal Go / Zy from page-90 cohort (~89%). */
  goOverZyIdeal: 0.89,
  /** Alternate textbook band 70–75% — used as secondary review flag. */
  goOverZyNarrowBand: { min: 0.7, max: 0.75 },
  /** Masseter hypertrophy flag when (Zy − Go) / Zy < 4%. */
  masseterGapMax: 0.04,
  /** Ft ≈ 80–85% of Zy; ideal delta ≈ 16%. */
  ftOverZy: { min: 0.8, max: 0.85 },
  /** Height:width ♀ 1.3, ♂ 1.35; Zy ≈ ~78% of height. */
  heightOverZyWomen: 1.3,
  heightOverZyMen: 1.35,
  zyOverHeightIdeal: 0.78,
  /** Lower third: Sn–St = 1/3, St–Me = 2/3. */
  upperShareOfLowerThird: 1 / 3,
  /** Nose width ≈ 1/5 face width; nasal index bands. */
  interalarOverFace: 0.2,
  nasalIndexLeptoMax: 60,
  nasalIndexMesoMax: 80,
  /** TVL offsets (profile, Arnett) — mm past(+) / short(−) of Sn vertical. */
  tvlNosePastMm: { min: 8, max: 10 },
  tvlUpperLipPastMm: { min: 2, max: 5 },
  tvlLowerLipPastMm: { min: 0, max: 3 },
  tvlPogonionShortMm: { min: 0, max: 4 },
  /** E-line (Ricketts): lips behind tip→pogonion line. */
  eLineUpperBehindMm: { min: 2, max: 6, avg: 4 },
  eLineLowerBehindMm: { min: 0, max: 4, avg: 2 }
} as const;

export type CardinalInjectionSiteId =
  | "brow-arch"
  | "zygion"
  | "gonion"
  | "menton-lateral"
  | "menton";

export interface CardinalInjectionSite {
  id: CardinalInjectionSiteId;
  label: string;
  location: string;
  objectives: string[];
  techniqueNote?: string;
  caution?: string;
  mapsToRegion:
    | "temple"
    | "cheek"
    | "jaw"
    | "chin"
    | "nose"
    | "lip"
    | "tear-trough";
}

/** Five cardinal frontal contouring sites (Fig 5-10). */
export const CARDINAL_INJECTION_SITES: CardinalInjectionSite[] = [
  {
    id: "brow-arch",
    label: "Eyebrow arching point",
    location: "Between middle & outer third of the brow",
    objectives: [
      "Dolichofacial lengthening",
      "Lift / project brow horizontally",
      "Reduce eyeball dominance"
    ],
    techniqueNote: "Frontotemporal volume can brighten the area and stretch mild lid ptosis.",
    mapsToRegion: "temple"
  },
  {
    id: "zygion",
    label: "Zygion",
    location: "Most lateral zygomatic arch",
    objectives: [
      "More triangular midface",
      "Deepen Zy–Go hollow",
      "Accentuate temporal fossa"
    ],
    techniqueNote: "Linear injections in superficial fat over the zygoma.",
    mapsToRegion: "cheek"
  },
  {
    id: "gonion",
    label: "Gonion",
    location: "Most posteroinferior mandibular angle",
    objectives: [
      "Squarer lower face",
      "Deepen Zy–Go hollow",
      "Define contour and ramus"
    ],
    mapsToRegion: "jaw"
  },
  {
    id: "menton-lateral",
    label: "Menton lateral",
    location: "Chin–mandibular body junction (Mel′)",
    objectives: ["Squarer chin", "Define mandibular body"],
    mapsToRegion: "chin"
  },
  {
    id: "menton",
    label: "Menton",
    location: "Lowest midline chin (Me′)",
    objectives: ["Lengthen the face", "Equalize lower-third proportion"],
    mapsToRegion: "chin"
  }
];

export const CHAPTER5_CEPHALOMETRIC_POINTS = [
  { abbr: "Tr", name: "Trichion", injectable: false, note: "Midline hairline — landmark only" },
  { abbr: "Oph", name: "Ophryon", injectable: false, note: "Deepest frontalis — landmark only" },
  { abbr: "G′", name: "Glabella", injectable: true, note: "Most protuberant mid-frontal" },
  { abbr: "N", name: "Nasion", injectable: true, note: "Deepest nasal root — high risk (Ch. 7)" },
  { abbr: "AN", name: "Apex nasi", injectable: true, note: "Soft-tissue tip — high risk (Ch. 7)" },
  { abbr: "Sn", name: "Subnasale", injectable: true, note: "Septum meets upper lip; TVL origin" },
  { abbr: "St", name: "Stomion", injectable: false, note: "Lip contact — landmark only" },
  { abbr: "B′", name: "B point", injectable: true, note: "Deepest mentolabial fold" },
  { abbr: "Gn′", name: "Gnathion", injectable: true, note: "Most anterior chin" },
  { abbr: "Me′", name: "Menton", injectable: true, note: "Lowest chin" },
  { abbr: "Ft", name: "Frontotemporal", injectable: true, note: "Temporal crest at brow tail" },
  { abbr: "Zy", name: "Zygion", injectable: true, note: "Most lateral zygomatic arch" },
  { abbr: "Go", name: "Gonion", injectable: true, note: "Mandibular angle" },
  { abbr: "Mel′", name: "Menton lateral", injectable: true, note: "Chin–jaw junction" }
] as const;

export const CHAPTER5_WORKFLOW_STEPS = [
  "Visual analysis",
  "Oral report (patient concerns)",
  "Caliper / digital measurements",
  "Photographic analysis (7 views)",
  "Classify structures: dominant / median / slightly dominant",
  "Present on large screen with tracings and a signed plan"
] as const;

export const CHAPTER5_PHOTO_VIEWS = [
  "Facial view from above",
  "Frontal — lips closed",
  "Frontal — lips parted",
  "Frontal — smiling",
  "Left profile",
  "Right profile",
  "Additional oblique as needed"
] as const;
