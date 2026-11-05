import type { Metadata } from "next";

import { CheckoutForm } from "@/components/CheckoutForm";
import { PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Subscribe to ElVIORA Studios monthly plans."
};

export default function SubscribePage() {
  return (
    <>
      <PageHero
        eyebrow="Checkout"
        title="Activate your monthly plan"
        lead="Pay securely (demo checkout today), then open the clinical Studio at app.elviora.cosmetic from your account."
      />
      <section className="mk-section !pt-4">
        <CheckoutForm />
      </section>
    </>
  );
}
