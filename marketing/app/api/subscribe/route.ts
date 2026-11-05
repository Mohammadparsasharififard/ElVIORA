import { NextResponse } from "next/server";

import { pricingTiers } from "@/lib/site";

type SubscribeBody = {
  name?: string;
  clinic?: string;
  email?: string;
  seats?: string | number;
  plan?: string;
};

export async function POST(request: Request) {
  let body: SubscribeBody;
  try {
    body = (await request.json()) as SubscribeBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const name = String(body.name || "").trim();
  const clinic = String(body.clinic || "").trim();
  const email = String(body.email || "").trim();
  const plan = String(body.plan || "studio").trim();
  const seats = Number(body.seats || 1);

  if (!name || !clinic || !email) {
    return NextResponse.json({ error: "Name, clinic, and email are required." }, { status: 400 });
  }

  const tier = pricingTiers.find((t) => t.id === plan);
  if (!tier) {
    return NextResponse.json({ error: "Unknown plan." }, { status: 400 });
  }

  const payload = {
    type: "subscribe_intent",
    receivedAt: new Date().toISOString(),
    name,
    clinic,
    email,
    seats: Number.isFinite(seats) && seats > 0 ? seats : 1,
    plan: tier.id,
    amountUsd: tier.price
  };

  console.info("[elviora-marketing] subscribe intent", payload);

  // When ready: create Stripe Checkout Session here and return { url }.
  return NextResponse.json({
    ok: true,
    id: `sub_${Date.now()}`,
    plan: tier.id,
    checkout: null,
    note: "Payment placeholder. Replace with Stripe Checkout Session creation."
  });
}
