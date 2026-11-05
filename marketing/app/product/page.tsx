import type { Metadata } from "next";
import Link from "next/link";

import { CtaBand, PageHero, SectionHeading } from "@/components/PageChrome";
import { Studio2DFrame, Studio3DFrame } from "@/components/StudioShowcase";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Product",
  description:
    "ElVIORA Studios: AI facial analysis, 2D consultation, and interactive 3D treatment planning for aesthetic clinics."
};

const benefits = [
  {
    title: "Faster chairside clarity",
    text: "2D mode loads quickly so you stay present with the patient — analyze, discuss, and align without breaking the appointment rhythm."
  },
  {
    title: "Planning on anatomy, not pixels",
    text: "Procedures edit anatomical regions. The original photo remains intact; visualization comes from controlled deformation and mesh work."
  },
  {
    title: "Premium 3D when it matters",
    text: "For complex cases, reconstruct a textured facial model, orbit freely, and simulate with depth that flat photo apps cannot match."
  },
  {
    title: "Reports that build trust",
    text: "Export consultation-ready views and planning notes that reinforce professionalism — with clear disclaimers baked into the product language."
  }
] as const;

export default function ProductPage() {
  return (
    <>
      <PageHero
        eyebrow="Product"
        title="A hybrid studio for facial aesthetics planning"
        lead="ElVIORA Studios combines AI facial analysis, professional 2D consultation, and interactive 3D treatment planning — purpose-built for aesthetic medicine workflows."
      >
        <div className="flex flex-wrap gap-3">
          <Link href="/demo" className="mk-btn-primary">
            Request a demo
          </Link>
          <Link href="/features" className="mk-btn-ghost">
            Feature deep-dive
          </Link>
        </div>
      </PageHero>

      <section className="mk-section !pt-0">
        <div className="mk-container space-y-10">
          <div>
            <p className="mk-eyebrow">Studio preview</p>
            <h2 className="mt-3 font-display text-3xl text-ink sm:text-4xl">
              What practitioners see at {site.domains.app}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
              Illustrative frames of the live Studio UI — harmony landmarks in 2D
              and photo-matched 3D planning. Replace with production screenshots
              when you capture them from the app.
            </p>
          </div>
          <div className="grid gap-8 lg:grid-cols-2">
            <Studio2DFrame />
            <Studio3DFrame />
          </div>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container grid gap-14 lg:grid-cols-2">
          <div className="space-y-10">
            <div className="border-t border-gold/30 pt-6">
              <h2 className="font-display text-3xl text-ink">2D Consultation Mode</h2>
              <p className="mt-4 text-muted leading-relaxed">
                Designed for everyday appointments. Upload a patient photo, run AI
                facial analysis, review measurements and harmony cues, simulate
                region-aware procedures, and present before/after planning views —
                typically in under a few seconds of load time.
              </p>
            </div>
            <div className="border-t border-gold/30 pt-6">
              <h2 className="font-display text-3xl text-ink">3D Planning Mode</h2>
              <p className="mt-4 text-muted leading-relaxed">
                Premium reconstruction turns the portrait into a textured, editable
                facial mesh. Orbit, pan, and zoom. Treat the mesh as the clinical
                planning object — then render photorealistic views for patient
                communication without altering the source image.
              </p>
            </div>
            <div className="border-t border-gold/30 pt-6">
              <h2 className="font-display text-3xl text-ink">Aesthetic workflow</h2>
              <p className="mt-4 text-muted leading-relaxed">
                Supported planning regions include lips, chin, jawline, cheeks,
                temples, nose, tear trough, neuromodulator zones, thread-lift
                concepts, and skin improvement visualization — always framed as
                consultation aids, not outcome guarantees.
              </p>
            </div>
          </div>

          <div>
            <SectionHeading eyebrow="For clinics & practitioners" title="Benefits that show up in the room" />
            <ul className="mt-10 space-y-8">
              {benefits.map((b) => (
                <li key={b.title}>
                  <h3 className="text-sm font-medium uppercase tracking-[0.16em] text-gold">{b.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{b.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <CtaBand title="Bring hybrid planning into your practice" />
    </>
  );
}
