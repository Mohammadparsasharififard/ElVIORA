import type { Metadata } from "next";

import { CtaBand, PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "vs traditional workflow",
  description: "How ElVIORA Studios compares to traditional aesthetics consultation workflows."
};

const rows = [
  {
    topic: "Patient photo handling",
    traditional: "Ad-hoc phone photos, filters, or consumer apps",
    elviora: "Structured upload / capture into a dedicated planning studio"
  },
  {
    topic: "Simulation method",
    traditional: "Global warp, liquefy, or rough markup",
    elviora: "Region-aware deformation; 3D mesh procedures when needed"
  },
  {
    topic: "Measurements",
    traditional: "Manual rulers or none",
    elviora: "AI landmarks with consultation planning metrics"
  },
  {
    topic: "Patient understanding",
    traditional: "Verbal explanation + static photos",
    elviora: "Interactive before/after and orbitable 3D views"
  },
  {
    topic: "Documentation",
    traditional: "Scattered files across devices",
    elviora: "Treatment-oriented reports from one workspace"
  },
  {
    topic: "Claims posture",
    traditional: "Often overstated “results” imagery",
    elviora: "Explicit consultation-only language and disclaimers"
  }
] as const;

export default function ComparePage() {
  return (
    <>
      <PageHero
        eyebrow="Comparison"
        title="Traditional workflow vs ElVIORA Studios"
        lead="Not another beauty filter — a professional planning layer for aesthetic consultations."
      />

      <section className="mk-section !pt-8">
        <div className="mk-container overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-[0.18em] text-muted">
                <th className="py-4 pr-4 font-medium">Dimension</th>
                <th className="py-4 pr-4 font-medium">Traditional</th>
                <th className="py-4 font-medium text-gold">ElVIORA</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.topic} className="border-b border-line/70 align-top">
                  <td className="py-5 pr-4 font-medium text-ink">{row.topic}</td>
                  <td className="py-5 pr-4 text-muted">{row.traditional}</td>
                  <td className="py-5 text-ink/90">{row.elviora}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
