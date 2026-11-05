import type { Metadata } from "next";

import { CtaBand, PageHero, SectionHeading } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "Features",
  description: "Deep-dive into ElVIORA Studios features for aesthetic clinics."
};

const groups = [
  {
    title: "Analysis",
    items: [
      "AI facial landmark detection",
      "Proportion & symmetry planning metrics",
      "Harmony / Arnett-style consultation references",
      "Skin and structural cues for discussion"
    ]
  },
  {
    title: "2D consultation",
    items: [
      "Sub-second chairside-oriented load path",
      "Region-aware procedure simulation",
      "Before / after slider presentations",
      "Localized mesh deformation — no global stretch"
    ]
  },
  {
    title: "3D planning",
    items: [
      "Textured facial mesh reconstruction",
      "Orbit, pan, zoom, perspective control",
      "Vertex-group / region editing for procedures",
      "Photorealistic render from modified mesh"
    ]
  },
  {
    title: "Clinic operations",
    items: [
      "Treatment report export",
      "Multi-seat Studio & Maison plans",
      "Branding-ready report surfaces (Studio+)",
      "Portal link into the clinical app"
    ]
  }
] as const;

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        eyebrow="Features"
        title="Everything a modern aesthetics studio needs to plan"
        lead="A deeper look at the capabilities behind ElVIORA’s hybrid engine — analysis, 2D speed, 3D depth, and clinic-ready communication."
      />

      <section className="mk-section">
        <div className="mk-container grid gap-12 md:grid-cols-2">
          {groups.map((g) => (
            <div key={g.title} className="border-t border-gold/30 pt-6">
              <SectionHeading title={g.title} />
              <ul className="mt-6 space-y-3">
                {g.items.map((item) => (
                  <li key={item} className="flex gap-3 text-sm text-muted">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-gold" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <CtaBand />
    </>
  );
}
