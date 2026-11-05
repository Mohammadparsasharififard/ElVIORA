import type { Metadata } from "next";

import { DemoForm } from "@/components/DemoForm";
import { PageHero } from "@/components/PageChrome";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Request a demo",
  description: "Book a guided demo of ElVIORA Studios for your clinic."
};

export default function DemoPage() {
  return (
    <>
      <PageHero
        eyebrow="Request a demo"
        title="See the hybrid studio with your cases in mind"
        lead="Share a few details and we will schedule a focused walkthrough of 2D consultation and 3D planning — tailored to how your clinic works."
      />

      <section className="mk-section !pt-6">
        <div className="mk-container grid gap-12 lg:grid-cols-[1fr_0.85fr]">
          <div className="border border-line bg-forest-deep/45 p-6 sm:p-10">
            <DemoForm />
          </div>
          <div className="space-y-8 lg:pt-4">
            <div>
              <p className="mk-eyebrow">What to expect</p>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
                <li>30–45 minute live session with your team</li>
                <li>2D chairside flow and 3D reconstruction overview</li>
                <li>Seat and pricing guidance for your locations</li>
                <li>Clear next steps toward a monthly subscription</li>
              </ul>
            </div>
            <div>
              <p className="mk-eyebrow">Prefer email</p>
              <p className="mt-3 text-sm text-muted">
                Write to{" "}
                <a className="text-gold hover:text-gold-soft" href={`mailto:${site.email}`}>
                  {site.email}
                </a>{" "}
                or call {site.phone}.
              </p>
            </div>
            <p className="text-xs leading-relaxed text-muted">
              Demo requests are stored via a placeholder API route (and can emit a mailto
              fallback). Point <code className="text-ink/80">/api/demo</code> at HubSpot,
              Salesforce, or your inbox webhook when you go live.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
