import Link from "next/link";

import { FaqList } from "@/components/FaqList";
import { HeroVisual } from "@/components/HeroVisual";
import { CtaBand, SectionHeading } from "@/components/PageChrome";
import { StudioShowcase } from "@/components/StudioShowcase";
import { site } from "@/lib/site";

const pillars = [
  {
    title: "2D consultation",
    text: "Upload, analyze, and plan within seconds — measurements, harmony cues, and before/after views for the chairside conversation."
  },
  {
    title: "3D treatment planning",
    text: "Reconstruct a textured facial mesh. Orbit, refine anatomical regions, and visualize procedures on geometry — not pixel stretch."
  },
  {
    title: "Aesthetic workflow",
    text: "From capture to report: a clinic-ready path that keeps identity, proportions, and planning intent intact."
  }
] as const;

const proofs = [
  { quote: "Our consultations finally look as refined as our treatments.", who: "Medical director", where: "Boutique aesthetics clinic" },
  { quote: "Patients understand the plan because they can see the plan.", who: "Injector lead", where: "Multi-provider practice" },
  { quote: "The hybrid 2D/3D flow matches how we actually work day to day.", who: "Plastic surgeon", where: "Private surgical suite" }
] as const;

export default function HomePage() {
  return (
    <>
      {/* One composition: brand + headline + support + CTAs + full-bleed visual */}
      <section className="relative min-h-[100svh] overflow-hidden">
        <HeroVisual />
        <div className="mk-container relative flex min-h-[100svh] flex-col justify-end pb-16 pt-28 sm:justify-center sm:pb-24 sm:pt-32">
          <div className="max-w-xl">
            <p className="mk-eyebrow animate-mk-fade">ElVIORA Studios</p>
            <h1 className="mt-5 font-display text-[3.1rem] leading-[0.98] tracking-[-0.03em] text-ink animate-mk-rise sm:text-6xl md:text-7xl">
              El<span className="text-gold">VIORA</span>
            </h1>
            <p
              className="mt-5 max-w-md text-lg font-light leading-relaxed text-ink/85 animate-mk-rise sm:text-xl"
              style={{ animationDelay: "120ms" }}
            >
              Facial aesthetics planning for clinics that refuse to guess.
            </p>
            <p
              className="mt-4 max-w-md text-sm leading-relaxed text-muted animate-mk-rise"
              style={{ animationDelay: "200ms" }}
            >
              AI analysis, 2D consultation clarity, and interactive 3D
              visualization — professional planning, never a promised outcome.
            </p>
            <div
              className="mt-9 flex flex-wrap gap-3 animate-mk-rise"
              style={{ animationDelay: "280ms" }}
            >
              <Link href="/demo" className="mk-btn-primary">
                Request a demo
              </Link>
              <Link href="/register" className="mk-btn-ghost">
                Register & subscribe
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mk-section border-t border-line">
        <div className="mk-container">
          <SectionHeading
            eyebrow="Inside the Studio"
            title="The workspace clinics open after they subscribe"
            lead={`Product UI from the planning app — 2D harmony analysis and 3D mesh planning. Live product at ${site.domains.app}.`}
          />
          <div className="mt-12">
            <StudioShowcase layout="split" />
          </div>
        </div>
      </section>

      <section className="mk-section border-t border-line">
        <div className="mk-container">
          <SectionHeading
            eyebrow="The studio"
            title="Built for the consultation that decides the treatment"
            lead="ElVIORA Studios unifies chairside speed with planning depth — so practitioners communicate with precision and patients leave with clarity."
          />
          <div className="mt-14 grid gap-10 md:grid-cols-3">
            {pillars.map((p, i) => (
              <div
                key={p.title}
                className="border-t border-gold/25 pt-6"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <h3 className="font-display text-2xl text-ink">{p.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted">{p.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section border-t border-line bg-forest-deep/40">
        <div className="mk-container grid items-center gap-12 lg:grid-cols-2">
          <SectionHeading
            eyebrow="How clinics use it"
            title="From capture to shared understanding"
            lead="A single monthly subscription brings analysis, simulation, and reporting into one elegant workspace — separate from ad-hoc photo apps and guesswork."
          />
          <ol className="space-y-6">
            {[
              ["Capture", "Front portrait or guided multi-view intake for deeper reconstruction."],
              ["Analyze", "Landmarks, proportions, symmetry, and planning references — consultation-ready."],
              ["Plan", "Region-aware procedures in 2D or editable 3D mesh — never global image stretch."],
              ["Align", "Before/after views and reports that help patients say yes with confidence."]
            ].map(([step, copy], i) => (
              <li key={step} className="flex gap-5">
                <span className="font-display text-3xl text-gold/70">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="text-sm font-medium uppercase tracking-[0.18em] text-ink">{step}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{copy}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="mk-container mt-10">
          <Link href="/how-it-works" className="text-sm text-gold transition hover:text-gold-soft">
            Explore the full workflow →
          </Link>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container">
          <SectionHeading
            eyebrow="Social proof"
            title="What practitioners notice first"
            lead="Placeholder voices for launch — replace with verified clinic testimonials as you close early partners."
          />
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {proofs.map((p) => (
              <blockquote key={p.who} className="border-l border-gold/35 pl-5">
                <p className="font-display text-xl leading-snug text-ink/95">“{p.quote}”</p>
                <footer className="mt-4 text-xs uppercase tracking-[0.16em] text-muted">
                  {p.who} · {p.where}
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section border-t border-line">
        <div className="mk-container max-w-3xl">
          <SectionHeading eyebrow="FAQ" title="Clear answers before you book a demo" />
          <div className="mt-10">
            <FaqList />
          </div>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
