/**
 * Filler planning guide for 2D analysis.
 *
 * Combines:
 * - Chapter 5 “Facial Analysis for Dermal Filler Injections” (filler.pdf) —
 *   anatomic sites, goals, techniques, cautions (no mL doses in that chapter)
 * - Prior facial-filler diagram dose ranges (syringe / mL planning hints)
 *
 * Brand examples are clinician reference only — ElVIORA does not recommend a product.
 */

import type { FillerRegionId } from "@/features/procedures/fillers/types";

import { CARDINAL_INJECTION_SITES } from "./chapter5-norms";

export interface HarmonyFillerGuide {
  regionId: string;
  label: string;
  volumeHint: string;
  productExamples: string;
  /** Ch.5 clinical objectives / technique. */
  objectives?: string;
  caution?: string;
  source: "chapter5" | "dose-diagram" | "both";
  mapsTo?: FillerRegionId;
}

const chapter5Sites: HarmonyFillerGuide[] = CARDINAL_INJECTION_SITES.map(
  (site) => ({
    regionId: site.id,
    label: site.label,
    volumeHint: "Dose per clinician / product IFU (Ch.5 has no mL table)",
    productExamples: "Hyaluronic acid (class named in Ch.5)",
    objectives: `${site.location}. ${site.objectives.join("; ")}${
      site.techniqueNote ? ` — ${site.techniqueNote}` : ""
    }`,
    caution: site.caution,
    source: "chapter5" as const,
    mapsTo: site.mapsToRegion
  })
);

const chapter5Extra: HarmonyFillerGuide[] = [
  {
    regionId: "nasion",
    label: "Nasion / nasal root (B)",
    volumeHint: "Extremely conservative",
    productExamples: "HA — high risk",
    objectives:
      "Project bridge; reduce dominant tip; regulate globe dominance; smooth aquiline curve. Ideal nasion ≈ upper eyelash margin; 4–6 mm below glabella.",
    caution: "Very dangerous — see Chapter 7 vascular anatomy.",
    source: "chapter5",
    mapsTo: "nose"
  },
  {
    regionId: "apex-nasi",
    label: "Nasal tip (A)",
    volumeHint: "Extremely conservative",
    productExamples: "HA — high risk",
    objectives:
      "Project tip; reduce dominant bridge/chin; convex profile; decrease apparent width. Decision: if A ≤ B consider tip — with extreme caution.",
    caution: "Very dangerous — see Chapter 7.",
    source: "chapter5",
    mapsTo: "nose"
  },
  {
    regionId: "supratip",
    label: "Supratip",
    volumeHint: "Extremely conservative",
    productExamples: "HA — high risk",
    objectives: "Supratip break / upturn / apparent width change.",
    caution: "Very dangerous — see Chapter 7.",
    source: "chapter5",
    mapsTo: "nose"
  },
  {
    regionId: "columella",
    label: "Columella / subnasale angle",
    volumeHint: "Conservative",
    productExamples: "Hyaluronic acid",
    objectives:
      "Open nasolabial angle; lower columella; shift TVL so it does not touch glabella; lengthen middle third.",
    source: "chapter5",
    mapsTo: "nose"
  },
  {
    regionId: "soft-pogonion",
    label: "Soft pogonion (C)",
    volumeHint: "Per TVL: 0–4 mm short of Sn vertical",
    productExamples: "Hyaluronic acid",
    objectives:
      "Ideal C > A > B. Advance chin; ↓ nose dominance; improve neck–jaw; ↓ convexity. If C < A → chin filler candidate. Severe deficiency may need surgery.",
    source: "chapter5",
    mapsTo: "chin"
  },
  {
    regionId: "mentolabial",
    label: "Mentolabial sulcus (B′)",
    volumeHint: "Conservative",
    productExamples: "Hyaluronic acid",
    objectives: "Open mentolabial angle; lengthen lower lip share of Sn–Me.",
    source: "chapter5",
    mapsTo: "chin"
  },
  {
    regionId: "philtrum",
    label: "Philtrum",
    volumeHint: "Conservative",
    productExamples: "Hyaluronic acid",
    objectives: "Lengthen upper lip (lower-third vertical tactics).",
    source: "chapter5",
    mapsTo: "lip"
  },
  {
    regionId: "lip-vermilion",
    label: "Lip vermilion",
    volumeHint: "Width +~2 mm/side max; leave 3 mm free at corners for volume-only",
    productExamples: "Hyaluronic acid",
    objectives:
      "Volume; eversion; white-roll. Align to TVL (UL +2–5 mm, LL +0–3 mm past). E-line: UL 2–6 mm behind, LL 0–4 mm behind.",
    source: "chapter5",
    mapsTo: "lip"
  },
  {
    regionId: "commissure",
    label: "Oral commissure",
    volumeHint: "Unilateral if one side is narrow to medial-iris line",
    productExamples: "Hyaluronic acid",
    objectives:
      "Widen mouth toward medial-iris line; treat only the narrow side when asymmetric.",
    source: "chapter5",
    mapsTo: "lip"
  },
  {
    regionId: "prejowl",
    label: "Prejowl / jowl fat",
    volumeHint: "With Go / Mel′ as needed",
    productExamples: "Hyaluronic acid ± suspension",
    objectives: "Jaw shape; inferior jowl fat traction may need suspension sutures.",
    source: "chapter5",
    mapsTo: "jaw"
  },
  {
    regionId: "masseter-note",
    label: "Masseter hypertrophy",
    volumeHint: "Prefer BoNTA when Zy−Go gap < 4%",
    productExamples: "Botulinum toxin (not filler first-line)",
    objectives:
      "Reduce Go width while Zy fillers increase midface; combined Zy+Go hollow for round faces.",
    caution: "Filler alone may worsen square appearance if masseter is hypertrophic.",
    source: "chapter5",
    mapsTo: "jaw"
  }
];

const doseDiagram: HarmonyFillerGuide[] = [
  {
    regionId: "lip",
    label: "Lip vermilion (dose diagram)",
    volumeHint: "Up to ~1 syringe total",
    productExamples: "Restylane Kysse / Juvéderm Volbella",
    source: "dose-diagram",
    mapsTo: "lip"
  },
  {
    regionId: "philtrum-dose",
    label: "Philtrum columns (dose diagram)",
    volumeHint: "~0.05 mL per column",
    productExamples: "Restylane Kysse / Juvéderm Volift",
    source: "dose-diagram",
    mapsTo: "lip"
  },
  {
    regionId: "chin",
    label: "Mentalis / chin (dose diagram)",
    volumeHint: "1–2 syringes",
    productExamples: "Restylane Volyme/Defyne / Juvéderm Voluma",
    source: "dose-diagram",
    mapsTo: "chin"
  },
  {
    regionId: "mentolabial-dose",
    label: "Mentolabial sulcus (dose diagram)",
    volumeHint: "~0.5 mL",
    productExamples: "Restylane Defyne/Volyme / Juvéderm Volift",
    source: "dose-diagram",
    mapsTo: "chin"
  },
  {
    regionId: "tear-trough",
    label: "Tear trough",
    volumeHint: "~0.05 mL per eye",
    productExamples: "Restylane Fynesse / Juvéderm Volbella",
    source: "dose-diagram",
    mapsTo: "tear-trough"
  },
  {
    regionId: "marionette",
    label: "Marionette lines",
    volumeHint: "~0.3 mL per side",
    productExamples: "Restylane Defyne/Kysse / Juvéderm Volift",
    source: "dose-diagram",
    mapsTo: "jaw"
  },
  {
    regionId: "malar",
    label: "Malar deficiency",
    volumeHint: "1–2 syringes per side",
    productExamples: "Restylane Defyne/Kysse / Juvéderm Volift",
    source: "dose-diagram",
    mapsTo: "cheek"
  },
  {
    regionId: "cheek",
    label: "Cheek / midface",
    volumeHint: "Align with malar / Zy support",
    productExamples: "Restylane Defyne/Kysse / Juvéderm Volift",
    objectives: "Linear superficial-fat Zy injections (Ch.5 technique).",
    source: "both",
    mapsTo: "cheek"
  },
  {
    regionId: "gonial-dose",
    label: "Gonial angle (dose diagram)",
    volumeHint: "0.5 mL–1 syringe per side",
    productExamples: "Restylane Defyne/Kysse / Juvéderm Volift",
    source: "dose-diagram",
    mapsTo: "jaw"
  },
  {
    regionId: "jaw",
    label: "Jawline / prejowl",
    volumeHint: "See gonial + marionette guidance",
    productExamples: "Restylane Defyne/Kysse / Juvéderm Volift",
    source: "both",
    mapsTo: "jaw"
  },
  {
    regionId: "orbital",
    label: "Orbital definition",
    volumeHint: "0.05–0.1 mL per orbit",
    productExamples: "Restylane Defyne / Kysse",
    source: "dose-diagram",
    mapsTo: "tear-trough"
  },
  {
    regionId: "zygomatic",
    label: "Zygomatic arch",
    volumeHint: "~0.5 mL per side",
    productExamples: "Restylane Volyme/Kysse / Juvéderm Volift",
    objectives: "Ch.5 Zy linear superficial fat.",
    source: "both",
    mapsTo: "temple"
  },
  {
    regionId: "temple",
    label: "Temple / frontotemporal",
    volumeHint: "Conservative — brow arch / Ft volume",
    productExamples: "Clinician preference / HA",
    objectives: "Brow arching, brighter area, mild ptosis stretch (Ch.5).",
    source: "both",
    mapsTo: "temple"
  },
  {
    regionId: "nose",
    label: "Nose (aggregate)",
    volumeHint: "0.05–0.4 mL by site (very conservative)",
    productExamples: "Restylane Kysse/Volyme / Juvéderm Volift/Voluma",
    caution: "Root / tip / supratip = very dangerous (Ch. 7).",
    source: "both",
    mapsTo: "nose"
  },
  {
    regionId: "perioral",
    label: "Fine perioral wrinkles",
    volumeHint: "~0.5 mL per side",
    productExamples: "Restylane Skinbooster/Fynesse / Juvéderm Hydrate",
    source: "dose-diagram",
    mapsTo: "lip"
  }
];

export const HARMONY_FILLER_GUIDE: HarmonyFillerGuide[] = [
  ...chapter5Sites,
  ...chapter5Extra,
  ...doseDiagram
];

/** Typical planning volumes aligned to the dose diagram (mL). */
export const HARMONY_VOLUME_RANGES: Record<
  FillerRegionId,
  { minMl: number; maxMl: number; typicalMl: number }
> = {
  lip: { minMl: 0.4, maxMl: 1.0, typicalMl: 0.7 },
  chin: { minMl: 0.5, maxMl: 2.0, typicalMl: 1.0 },
  jaw: { minMl: 0.5, maxMl: 2.0, typicalMl: 1.0 },
  cheek: { minMl: 0.5, maxMl: 2.0, typicalMl: 1.0 },
  temple: { minMl: 0.3, maxMl: 1.0, typicalMl: 0.5 },
  malar: { minMl: 0.4, maxMl: 1.5, typicalMl: 0.8 },
  nasolabial: { minMl: 0.3, maxMl: 1.2, typicalMl: 0.6 },
  marionette: { minMl: 0.3, maxMl: 1.0, typicalMl: 0.5 },
  "pre-jowl": { minMl: 0.4, maxMl: 1.2, typicalMl: 0.6 },
  nose: { minMl: 0.05, maxMl: 0.4, typicalMl: 0.15 },
  "tear-trough": { minMl: 0.05, maxMl: 0.3, typicalMl: 0.1 }
};
