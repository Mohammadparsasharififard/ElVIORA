"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useMemo, useState } from "react";

import { pricingTiers } from "@/lib/site";

function CheckoutInner() {
  const router = useRouter();
  const params = useSearchParams();
  const planId = params.get("plan") || "studio";
  const tier = useMemo(
    () => pricingTiers.find((t) => t.id === planId) ?? pricingTiers[1],
    [planId]
  );
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, plan: tier.id })
      });
      const json = (await res.json()) as { error?: string };
      if (res.status === 401) {
        router.push(`/login?next=${encodeURIComponent(`/pricing/subscribe?plan=${tier.id}`)}`);
        return;
      }
      if (!res.ok) throw new Error(json.error || "Payment failed.");
      router.push("/account?paid=1");
      router.refresh();
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Payment failed.");
    }
  }

  return (
    <div className="mk-container grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="border border-line bg-forest-deep/45 p-8">
        <p className="mk-eyebrow">Monthly subscription</p>
        <h2 className="mt-3 font-display text-4xl text-ink">{tier.name}</h2>
        <p className="mt-2 text-sm text-muted">{tier.blurb}</p>
        <p className="mt-6 font-display text-5xl text-ink">
          ${tier.price}
          <span className="text-lg text-muted">/mo</span>
        </p>
        <ul className="mt-6 space-y-2 text-sm text-muted">
          {tier.features.map((f) => (
            <li key={f}>▸ {f}</li>
          ))}
        </ul>
        <p className="mt-8 text-xs leading-relaxed text-muted">
          After payment, open the clinical workspace at{" "}
          <span className="text-gold">app.elviora.cosmetic</span> from your
          account dashboard. Billing and tickets stay on this site.
        </p>
        <Link href="/pricing" className="mt-6 inline-block text-sm text-gold hover:text-gold-soft">
          ← Change plan
        </Link>
      </aside>

      <form onSubmit={onSubmit} className="space-y-5 border border-line bg-forest-deep/35 p-6 sm:p-10">
        <p className="mk-eyebrow">Payment</p>
        <h3 className="font-display text-2xl text-ink">Secure checkout</h3>
        <div>
          <label className="mk-label" htmlFor="cardName">
            Name on card
          </label>
          <input id="cardName" name="cardName" required className="mk-input" autoComplete="cc-name" />
        </div>
        <div>
          <label className="mk-label" htmlFor="cardNumber">
            Card number
          </label>
          <input
            id="cardNumber"
            name="cardNumber"
            required
            inputMode="numeric"
            placeholder="4242 4242 4242 4242"
            className="mk-input"
            autoComplete="cc-number"
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mk-label" htmlFor="expiry">
              Expiry
            </label>
            <input
              id="expiry"
              name="expiry"
              required
              placeholder="MM/YY"
              className="mk-input"
              autoComplete="cc-exp"
            />
          </div>
          <div>
            <label className="mk-label" htmlFor="cvc">
              CVC
            </label>
            <input
              id="cvc"
              name="cvc"
              required
              inputMode="numeric"
              placeholder="123"
              className="mk-input"
              autoComplete="cc-csc"
            />
          </div>
        </div>
        <button type="submit" className="mk-btn-primary" disabled={status === "loading"}>
          {status === "loading" ? "Processing…" : `Pay $${tier.price}/mo`}
        </button>
        {message && <p className="text-sm text-red-300">{message}</p>}
        <p className="text-xs text-muted">
          Demo mode charges locally and activates a 30-day period (no real card
          network). Connect Stripe Checkout when you go live — the same form
          fields map cleanly.
        </p>
        <p className="text-xs text-muted">
          Need an account first?{" "}
          <Link
            href={`/register?next=${encodeURIComponent(`/pricing/subscribe?plan=${tier.id}`)}`}
            className="text-gold hover:text-gold-soft"
          >
            Register
          </Link>
        </p>
      </form>
    </div>
  );
}

export function CheckoutForm() {
  return (
    <Suspense fallback={<div className="mk-container text-muted">Loading checkout…</div>}>
      <CheckoutInner />
    </Suspense>
  );
}
