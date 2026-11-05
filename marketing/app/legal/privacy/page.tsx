import type { Metadata } from "next";
import Link from "next/link";

import { PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "Privacy policy stub for ElVIORA Studios."
};

export default function PrivacyPage() {
  return (
    <>
      <PageHero
        eyebrow="Legal"
        title="Privacy policy"
        lead="Stub document — replace with counsel-approved policy before public launch."
      />
      <section className="mk-section !pt-4">
        <div className="mk-container max-w-3xl space-y-5 text-sm leading-relaxed text-muted">
          <p>
            ElVIORA Studios (“we”) collect information you submit through forms
            (such as name, clinic, email, phone, and role) to respond to demo and
            subscription inquiries. We do not sell personal information.
          </p>
          <p>
            Clinical imagery processed in the Studio application is governed by
            your clinic’s deployment configuration and applicable agreements. See{" "}
            <Link href="/security" className="text-gold hover:text-gold-soft">
              Security & privacy
            </Link>
            .
          </p>
          <p>Contact: studios@elviora.com for privacy requests.</p>
          <p className="text-xs">Last updated: placeholder — August 2026.</p>
        </div>
      </section>
    </>
  );
}
