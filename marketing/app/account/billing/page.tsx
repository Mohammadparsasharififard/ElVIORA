"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { AccountShell } from "@/components/AccountShell";

type Sub = {
  planName: string;
  amountUsd: number;
  daysRemaining: number;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  paymentMethodLast4?: string;
  status: string;
  isActive: boolean;
};

export default function BillingPage() {
  const [sub, setSub] = useState<Sub | null | undefined>(undefined);

  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then((j: { subscription: Sub | null }) => setSub(j.subscription))
      .catch(() => setSub(null));
  }, []);

  return (
    <AccountShell>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-3xl text-ink">Billing & remaining time</h2>
          <p className="mt-2 text-sm text-muted">
            Manage your monthly subscription period. Live Stripe invoices can
            replace this local ledger when you go to production.
          </p>
        </div>

        {sub === undefined && <p className="text-sm text-muted">Loading billing…</p>}

        {sub === null && (
          <div className="border border-line p-6">
            <p className="text-sm text-muted">No subscription yet.</p>
            <Link href="/pricing" className="mk-btn-primary mt-4 inline-flex">
              Choose a plan
            </Link>
          </div>
        )}

        {sub && (
          <div className="border border-line bg-forest-deep/40 p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="mk-eyebrow">{sub.status}</p>
                <p className="mt-2 font-display text-4xl text-ink">{sub.planName}</p>
                <p className="mt-2 text-sm text-muted">${sub.amountUsd} / month</p>
              </div>
              <div className="text-right">
                <p className="font-display text-5xl text-gold">{sub.daysRemaining}</p>
                <p className="text-xs uppercase tracking-[0.18em] text-muted">days remaining</p>
              </div>
            </div>
            <div className="mk-rule my-6" />
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Period start</dt>
                <dd className="mt-1 text-ink">
                  {new Date(sub.currentPeriodStart).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Period end</dt>
                <dd className="mt-1 text-ink">
                  {new Date(sub.currentPeriodEnd).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Payment method</dt>
                <dd className="mt-1 text-ink">
                  {sub.paymentMethodLast4
                    ? `Card ending ···· ${sub.paymentMethodLast4}`
                    : "Not on file"}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Access</dt>
                <dd className="mt-1 text-ink">
                  {sub.isActive ? "Studio unlocked" : "Renew to restore access"}
                </dd>
              </div>
            </dl>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={`/pricing/subscribe?plan=studio`} className="mk-btn-primary">
                Renew / change plan
              </Link>
            </div>
          </div>
        )}
      </div>
    </AccountShell>
  );
}
