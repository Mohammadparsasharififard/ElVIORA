import type { Metadata } from "next";
import Link from "next/link";

import { CtaBand, PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "About",
  description: "The story behind ElVIORA Studios — facial aesthetics planning for modern clinics."
};

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="Intro / About"
        title="Planning software with the discipline of a clinical studio"
        lead="ElVIORA Studios exists because aesthetic consultations deserve more than filters and freehand guesses. We build tools that respect anatomy, identity, and the trust between practitioner and patient."
      />

      <section className="mk-section">
        <div className="mk-container grid gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-6 text-base leading-relaxed text-muted sm:text-lg">
            <p>
              Earlier approaches warped a 2D photo and called it planning. That
              architecture is not enough for serious aesthetic medicine. ElVIORA
              reconstructs manipulable facial structure, keeps the original image
              intact, and places procedures on regions that map to how clinicians
              actually think.
            </p>
            <p>
              The product language is deliberate:{" "}
              <span className="text-ink">consultation and visualization only</span>.
              Simulations are planning aids — never promised outcomes. That honesty
              is part of the brand.
            </p>
            <p>
              We design for practitioners who care about craft: aesthetic
              physicians, dermatologists, plastic surgeons, injectors, and clinic
              teams who want patients to feel informed — not sold.
            </p>
          </div>
          <aside className="border border-line bg-forest-deep/50 p-8">
            <p className="mk-eyebrow">Who it&apos;s for</p>
            <ul className="mt-5 space-y-3 text-sm text-ink/85">
              <li>Solo injectors building a refined consultation brand</li>
              <li>Multi-provider aesthetics clinics aligning on planning standards</li>
              <li>Surgical practices that need clearer pre-treatment dialogue</li>
              <li>Medical directors who want consistent, professional patient education</li>
            </ul>
            <Link href="/demo" className="mk-btn-primary mt-8 inline-flex">
              Meet the team via demo
            </Link>
          </aside>
        </div>
      </section>

      <section className="mk-section border-t border-line bg-forest-deep/35">
        <div className="mk-container max-w-3xl">
          <p className="mk-eyebrow">Trust</p>
          <h2 className="mt-3 font-display text-3xl text-ink sm:text-4xl">
            Elegance without overclaiming
          </h2>
          <p className="mt-5 text-muted leading-relaxed">
            Trust in aesthetic medicine is fragile. ElVIORA leans into precise
            visualization, measurable planning references, and transparent
            disclaimers — so your clinic can show ambition without inventing
            certainty. Review our{" "}
            <Link href="/security" className="text-gold hover:text-gold-soft">
              security & privacy
            </Link>{" "}
            posture and{" "}
            <Link href="/legal/disclaimer" className="text-gold hover:text-gold-soft">
              clinical disclaimer
            </Link>
            .
          </p>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
