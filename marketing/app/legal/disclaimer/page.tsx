import type { Metadata } from "next";

import { PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "Clinical disclaimer",
  description: "Clinical disclaimer for ElVIORA Studios."
};

export default function DisclaimerPage() {
  return (
    <>
      <PageHero
        eyebrow="Legal"
        title="Clinical disclaimer"
        lead="Aligned with product language in the ElVIORA Studio application."
      />
      <section className="mk-section !pt-4">
        <div className="mk-container max-w-3xl space-y-5 text-sm leading-relaxed text-muted">
          <p>
            ElVIORA Studios provides AI-powered facial aesthetics planning tools
            for professional consultation and visualization only. Simulations,
            measurements, overlays, and reports are planning aids. They are not
            diagnoses, prescriptions, or guaranteed clinical outcomes.
          </p>
          <p>
            All treatment decisions remain the responsibility of licensed
            practitioners exercising independent clinical judgment. Patients should
            be informed that visualized results may differ from actual outcomes.
          </p>
        </div>
      </section>
    </>
  );
}
