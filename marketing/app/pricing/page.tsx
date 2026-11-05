import type { Metadata } from "next";
import Link from "next/link";

import { CtaBand, PageHero } from "@/components/PageChrome";
import { pricingTiers } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Monthly subscription plans for ElVIORA Studios — Atelier, Studio, and Maison."
};

export default function PricingPage() {
  return (
    <>
      <PageHero
        eyebrow="Pricing / Subscription"
        title="Monthly plans for practices that plan with intent"
        lead="Simple monthly tiers. Register your clinic, check out, then launch the Studio at app.elviora.cosmetic. Account dashboard tracks remaining days, billing, and support tickets."
      />

      <section className="mk-section !pt-10">
        <div className="mk-container grid gap-6 lg:grid-cols-3">
          {pricingTiers.map((tier) => (
            <div
              key={tier.id}
              className={`flex flex-col border p-8 ${
                tier.highlighted
                  ? "border-gold/55 bg-gradient-to-b from-gold-mute to-forest-deep/40"
                  : "border-line bg-forest-deep/35"
              }`}
            >
              {tier.highlighted && (
                <p className="mb-3 text-[0.65rem] uppercase tracking-[0.24em] text-gold">
                  Most chosen
                </p>
              )}
              <h2 className="font-display text-3xl text-ink">{tier.name}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">{tier.blurb}</p>
              <p className="mt-8 flex items-baseline gap-1">
                <span className="font-display text-5xl text-ink">${tier.price}</span>
                <span className="text-sm text-muted">/{tier.cadence}</span>
              </p>
              <ul className="mt-8 flex-1 space-y-3 text-sm text-ink/80">
                {tier.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="text-gold">▸</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                href={tier.id === "maison" ? "/demo" : `/pricing/subscribe?plan=${tier.id}`}
                className={`mt-10 w-full text-center ${
                  tier.highlighted ? "mk-btn-primary" : "mk-btn-ghost"
                }`}
              >
                {tier.cta}
              </Link>
            </div>
          ))}
        </div>
        <p className="mk-container mt-8 text-center text-xs text-muted">
          Prices shown in USD for planning purposes. Enterprise agreements and annual discounts
          available on request. Checkout activates a local 30-day period until Stripe is connected.
        </p>
      </section>

      <CtaBand title="Not sure which plan fits?" lead="Book a demo — we’ll map seats, locations, and 2D/3D needs to the right tier." />
    </>
  );
}
