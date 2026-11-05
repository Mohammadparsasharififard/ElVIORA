import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { pricingTiers, type PlanId } from "@/lib/site";
import { upsertSubscription } from "@/lib/store";

type Body = {
  plan?: string;
  cardNumber?: string;
  cardName?: string;
  expiry?: string;
  cvc?: string;
};

function last4(card: string) {
  const digits = card.replace(/\D/g, "");
  return digits.slice(-4) || "0000";
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: Body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const plan = String(body.plan || "studio") as PlanId;
  const tier = pricingTiers.find((t) => t.id === plan);
  if (!tier) {
    return NextResponse.json({ error: "Unknown plan." }, { status: 400 });
  }

  const cardNumber = String(body.cardNumber || "").replace(/\s+/g, "");
  const cardName = String(body.cardName || "").trim();
  const expiry = String(body.expiry || "").trim();
  const cvc = String(body.cvc || "").trim();

  // Demo checkout: accept any plausible card shape. Swap for Stripe PaymentIntent / Checkout.
  if (cardNumber.length < 13 || !cardName || !expiry || cvc.length < 3) {
    return NextResponse.json(
      { error: "Enter a valid card number, name, expiry, and CVC." },
      { status: 400 }
    );
  }

  const subscription = await upsertSubscription({
    userId: user.id,
    plan: tier.id,
    seats: tier.seats,
    amountUsd: tier.price,
    periodDays: 30,
    paymentMethodLast4: last4(cardNumber)
  });

  console.info("[elviora-marketing] checkout completed", {
    userId: user.id,
    plan: tier.id,
    amountUsd: tier.price,
    subscriptionId: subscription.id
  });

  return NextResponse.json({
    ok: true,
    subscription,
    note: process.env.STRIPE_SECRET_KEY
      ? "Stripe key present — replace mock charge with Stripe API."
      : "Demo payment recorded locally. Connect Stripe for live charging."
  });
}
