import type { Metadata } from "next";
import { Suspense } from "react";

import { RegisterForm } from "@/components/AuthForms";
import { PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "Register",
  description: "Create your ElVIORA Studios clinic account."
};

function RegisterInner({
  searchParams
}: {
  searchParams?: { next?: string };
}) {
  const next = searchParams?.next || "/pricing";
  return <RegisterForm nextHref={next} />;
}

export default function RegisterPage({
  searchParams
}: {
  searchParams?: { next?: string };
}) {
  return (
    <>
      <PageHero
        eyebrow="Create account"
        title="Register your clinic"
        lead="One account for billing, remaining subscription days, support tickets, and access to the Studio at app.elviora.cosmetic."
      />
      <section className="mk-section !pt-2">
        <div className="mk-container max-w-xl border border-line bg-forest-deep/35 p-6 sm:p-10">
          <Suspense fallback={<p className="text-muted">Loading…</p>}>
            <RegisterInner searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </>
  );
}
