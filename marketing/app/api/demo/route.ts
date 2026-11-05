import { NextResponse } from "next/server";

import { site } from "@/lib/site";

type DemoBody = {
  name?: string;
  clinic?: string;
  email?: string;
  phone?: string;
  role?: string;
  message?: string;
};

export async function POST(request: Request) {
  let body: DemoBody;
  try {
    body = (await request.json()) as DemoBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const name = String(body.name || "").trim();
  const clinic = String(body.clinic || "").trim();
  const email = String(body.email || "").trim();
  const phone = String(body.phone || "").trim();
  const role = String(body.role || "").trim();
  const message = String(body.message || "").trim();

  if (!name || !clinic || !email || !role) {
    return NextResponse.json(
      { error: "Name, clinic, email, and role are required." },
      { status: 400 }
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const payload = {
    type: "demo_request",
    receivedAt: new Date().toISOString(),
    name,
    clinic,
    email,
    phone,
    role,
    message
  };

  // Placeholder persistence: log for operators; swap for CRM webhook / Resend / HubSpot.
  console.info("[elviora-marketing] demo request", payload);

  const mailto = `mailto:${site.email}?subject=${encodeURIComponent(
    `Demo request — ${clinic}`
  )}&body=${encodeURIComponent(
    `Name: ${name}\nClinic: ${clinic}\nEmail: ${email}\nPhone: ${phone}\nRole: ${role}\n\n${message}`
  )}`;

  return NextResponse.json({
    ok: true,
    id: `demo_${Date.now()}`,
    mailto,
    note: "Stored via placeholder API. Connect CRM by replacing this route handler."
  });
}
