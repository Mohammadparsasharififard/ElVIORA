import type { Metadata } from "next";
import Link from "next/link";

import { CtaBand, PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "Security & privacy",
  description: "Security and privacy posture for ElVIORA Studios."
};

export default function SecurityPage() {
  return (
    <>
      <PageHero
        eyebrow="Security & privacy"
        title="Clinic trust starts with how imagery is treated"
        lead="ElVIORA is built for professional consultation settings. This page summarizes the current posture and the controls we recommend as you move to production."
      />

      <section className="mk-section">
        <div className="mk-container max-w-3xl space-y-10 text-muted leading-relaxed">
          <div>
            <h2 className="font-display text-2xl text-ink">Current posture</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm sm:text-base">
              <li>Patient imagery is used for planning within clinical sessions.</li>
              <li>Product copy emphasizes consultation visualization — not diagnostic claims.</li>
              <li>Marketing site demo leads are contact data only (no clinical images).</li>
              <li>Studio app and marketing site remain separate deployments.</li>
            </ul>
          </div>
          <div>
            <h2 className="font-display text-2xl text-ink">Production recommendations</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm sm:text-base">
              <li>Enforce TLS everywhere; store secrets outside the client bundle.</li>
              <li>Define retention windows for portraits and reconstructed meshes.</li>
              <li>Add clinic-admin controls for export, purge, and access roles.</li>
              <li>Complete a formal privacy policy review with counsel in your jurisdictions.</li>
              <li>Consider BAA / regional hosting where regulations require it.</li>
            </ul>
          </div>
          <p className="text-sm">
            Legal stubs:{" "}
            <Link href="/legal/privacy" className="text-gold hover:text-gold-soft">
              Privacy policy
            </Link>
            {" · "}
            <Link href="/legal/terms" className="text-gold hover:text-gold-soft">
              Terms
            </Link>
            {" · "}
            <Link href="/legal/disclaimer" className="text-gold hover:text-gold-soft">
              Clinical disclaimer
            </Link>
          </p>
        </div>
      </section>

      <CtaBand title="Need a security review package?" lead="Maison-tier conversations include architecture walkthroughs for your compliance team." />
    </>
  );
}
