import type { Metadata } from "next";
import Link from "next/link";

import { CtaBand, PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "Clinic use cases",
  description: "How different aesthetics practices use ElVIORA Studios."
};

const cases = [
  {
    title: "Solo injector atelier",
    text: "Run polished 2D consultations in minutes, export a clean plan, and keep your brand feeling boutique — without hiring a full imaging team."
  },
  {
    title: "Multi-provider aesthetics clinic",
    text: "Standardize how every chair presents harmony and procedure options. Studio seats keep the team aligned on planning language."
  },
  {
    title: "Surgical practice",
    text: "Use 3D planning for complex contour conversations and reserve 2D for high-throughput follow-ups and injectables days."
  },
  {
    title: "Medical spa with consulting MD",
    text: "Give consultants a shared visual vocabulary so recommendations feel consistent across locations and patient journeys."
  }
] as const;

export default function UseCasesPage() {
  return (
    <>
      <PageHero
        eyebrow="Clinic use cases"
        title="One studio, many practice shapes"
        lead="Whether you are a solo atelier or a multi-site maison, ElVIORA adapts to how consultations actually run."
      >
        <Link href="/demo" className="mk-btn-primary">
          Map your use case in a demo
        </Link>
      </PageHero>

      <section className="mk-section">
        <div className="mk-container grid gap-10 md:grid-cols-2">
          {cases.map((c) => (
            <div key={c.title} className="border-t border-gold/30 pt-6">
              <h2 className="font-display text-2xl text-ink">{c.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">{c.text}</p>
            </div>
          ))}
        </div>
      </section>

      <CtaBand />
    </>
  );
}
