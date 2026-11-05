import type { Metadata } from "next";

import { PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "Terms of use stub for ElVIORA Studios."
};

export default function TermsPage() {
  return (
    <>
      <PageHero
        eyebrow="Legal"
        title="Terms of use"
        lead="Stub terms for the marketing site and subscription intent flows. Replace before accepting paid customers."
      />
      <section className="mk-section !pt-4">
        <div className="mk-container max-w-3xl space-y-5 text-sm leading-relaxed text-muted">
          <p>
            By accessing this website you agree to use it for lawful business
            purposes related to evaluating or purchasing ElVIORA Studios. Content
            is provided for informational purposes and may change without notice.
          </p>
          <p>
            Software subscriptions are subject to a separate customer agreement.
            Marketing pricing is illustrative until checkout is enabled.
          </p>
          <p>
            ElVIORA is not a medical device for diagnosis or treatment
            determination. See the clinical disclaimer.
          </p>
        </div>
      </section>
    </>
  );
}
