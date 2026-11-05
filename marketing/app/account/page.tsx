"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { AccountShell } from "@/components/AccountShell";
import { site } from "@/lib/site";

type AccountData = {
  user: { name: string };
  subscription: {
    planName: string;
    daysRemaining: number;
    isActive: boolean;
    currentPeriodEnd: string;
    amountUsd: number;
    status: string;
  } | null;
  tickets: { id: string; subject: string; status: string }[];
};

function OverviewInner() {
  const params = useSearchParams();
  const paid = params.get("paid") === "1";
  const [data, setData] = useState<AccountData | null>(null);

  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then((j) => setData(j as AccountData))
      .catch(() => setData(null));
  }, []);

  if (!data) {
    return <p className="text-sm text-muted">Loading overview…</p>;
  }

  const sub = data.subscription;
  const openTickets = data.tickets.filter((t) => t.status !== "resolved").length;

  return (
    <div className="space-y-8">
      {paid && (
        <p className="border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold-soft">
          Payment received. Your subscription period is active — open the Studio
          whenever you are ready.
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-3">
        <div className="border border-line bg-forest-deep/40 p-5">
          <p className="mk-eyebrow">Plan</p>
          <p className="mt-3 font-display text-3xl text-ink">
            {sub?.planName ?? "None"}
          </p>
          <p className="mt-2 text-xs text-muted">
            {sub ? `$${sub.amountUsd}/mo · ${sub.status}` : "Choose a plan to unlock Studio"}
          </p>
        </div>
        <div className="border border-line bg-forest-deep/40 p-5">
          <p className="mk-eyebrow">Days remaining</p>
          <p className="mt-3 font-display text-3xl text-ink">
            {sub ? sub.daysRemaining : "—"}
          </p>
          <p className="mt-2 text-xs text-muted">
            {sub
              ? `Renews / ends ${new Date(sub.currentPeriodEnd).toLocaleDateString()}`
              : "No active period"}
          </p>
        </div>
        <div className="border border-line bg-forest-deep/40 p-5">
          <p className="mk-eyebrow">Support</p>
          <p className="mt-3 font-display text-3xl text-ink">{openTickets}</p>
          <p className="mt-2 text-xs text-muted">Open tickets</p>
        </div>
      </div>

      <div className="border border-line bg-forest-deep/35 p-6">
        <p className="mk-eyebrow">Clinical workspace</p>
        <h2 className="mt-2 font-display text-2xl text-ink">
          Studio runs at {site.domains.app}
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
          This marketing site handles registration, billing, and tickets. The
          planning product — 2D consultation and 3D reconstruction — lives on the
          Studio subdomain. Locally that is usually{" "}
          <code className="text-gold/80">localhost:3000</code>.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <a href={site.appUrl} className="mk-btn-primary" rel="noreferrer">
            Launch Studio
          </a>
          {!sub?.isActive && (
            <Link href="/pricing" className="mk-btn-ghost">
              Activate subscription
            </Link>
          )}
          <Link href="/account/tickets" className="mk-btn-ghost">
            Open a ticket
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <AccountShell>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <OverviewInner />
      </Suspense>
    </AccountShell>
  );
}
