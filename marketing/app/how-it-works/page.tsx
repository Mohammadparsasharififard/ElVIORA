import type { Metadata } from "next";
import Link from "next/link";

import { CtaBand, PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "How it works",
  description: "The ElVIORA Studios workflow from capture to treatment report."
};

const steps = [
  {
    title: "Upload or capture",
    body: "Start with a clear frontal portrait. For advanced 3D, add guided profile views to strengthen reconstruction."
  },
  {
    title: "Detect & analyze",
    body: "Face and landmark detection feed measurements, symmetry cues, and planning references calibrated for consultation use."
  },
  {
    title: "Choose your mode",
    body: "Stay in fast 2D for most appointments, or enable 3D Planning to reconstruct a textured, editable facial mesh."
  },
  {
    title: "Simulate with restraint",
    body: "Procedures target anatomical regions — fillers, neuromodulators, contour concepts — without globally stretching the photograph."
  },
  {
    title: "Communicate & document",
    body: "Before/after views and treatment reports help align expectations. Always framed as planning visualization, not a guarantee."
  }
] as const;

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="How it works"
        title="A calm path from photo to shared plan"
        lead="Five movements. One monthly studio. Built to feel closer to medical planning software than a consumer beauty filter."
      >
        <Link href="/demo" className="mk-btn-primary">
          Watch it live — request demo
        </Link>
      </PageHero>

      <section className="mk-section">
        <div className="mk-container max-w-3xl space-y-0">
          {steps.map((step, i) => (
            <div key={step.title} className="grid gap-4 border-t border-line py-10 sm:grid-cols-[7rem_1fr]">
              <p className="font-display text-4xl text-gold/60">{String(i + 1).padStart(2, "0")}</p>
              <div>
                <h2 className="font-display text-2xl text-ink sm:text-3xl">{step.title}</h2>
                <p className="mt-3 text-muted leading-relaxed">{step.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <CtaBand />
    </>
  );
}
