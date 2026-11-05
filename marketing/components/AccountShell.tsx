"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { site } from "@/lib/site";

type AccountPayload = {
  user: { name: string; email: string; clinic: string };
  subscription: {
    planName: string;
    status: string;
    daysRemaining: number;
    isActive: boolean;
    currentPeriodEnd: string;
    amountUsd: number;
    paymentMethodLast4?: string;
  } | null;
};

const links = [
  { href: "/account", label: "Overview" },
  { href: "/account/billing", label: "Billing" },
  { href: "/account/tickets", label: "Support tickets" }
] as const;

export function AccountShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [data, setData] = useState<AccountPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/account");
      if (res.status === 401) {
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        return;
      }
      const json = (await res.json()) as AccountPayload;
      if (!cancelled) {
        setData(json);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  if (loading || !data) {
    return (
      <div className="mk-container py-28 text-sm text-muted">Loading your account…</div>
    );
  }

  return (
    <div className="mk-container pb-20 pt-28">
      <div className="flex flex-col gap-3 border-b border-line pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mk-eyebrow">Clinic account</p>
          <h1 className="mt-2 font-display text-4xl text-ink">{data.user.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {data.user.clinic} · {data.user.email}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href={site.appUrl}
            className="mk-btn-primary !py-2.5"
            rel="noreferrer"
          >
            Open Studio
          </a>
          <button type="button" onClick={logout} className="mk-btn-ghost !py-2.5">
            Sign out
          </button>
        </div>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[200px_1fr]">
        <nav className="flex flex-row gap-4 overflow-x-auto lg:flex-col lg:gap-2">
          {links.map((l) => {
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`whitespace-nowrap text-sm transition ${
                  active ? "text-gold" : "text-muted hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div>{children}</div>
      </div>
    </div>
  );
}
