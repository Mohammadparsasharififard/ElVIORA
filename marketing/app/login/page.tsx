import type { Metadata } from "next";
import { Suspense } from "react";

import { LoginForm } from "@/components/AuthForms";
import { PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your ElVIORA Studios clinic account."
};

function LoginInner({ searchParams }: { searchParams?: { next?: string } }) {
  const next = searchParams?.next || "/account";
  return <LoginForm nextHref={next} />;
}

export default function LoginPage({
  searchParams
}: {
  searchParams?: { next?: string };
}) {
  return (
    <>
      <PageHero
        eyebrow="Sign in"
        title="Welcome back"
        lead="Manage subscription remaining days, billing, and support — then launch the Studio workspace."
      />
      <section className="mk-section !pt-2">
        <div className="mk-container max-w-md border border-line bg-forest-deep/35 p-6 sm:p-10">
          <Suspense fallback={<p className="text-muted">Loading…</p>}>
            <LoginInner searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </>
  );
}
