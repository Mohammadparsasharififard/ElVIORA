import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import { createTicket, listTicketsForUser } from "@/lib/store";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  const tickets = await listTicketsForUser(user.id);
  return NextResponse.json({ tickets });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: {
    subject?: string;
    category?: string;
    body?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const subject = String(body.subject || "").trim();
  const message = String(body.body || "").trim();
  const category = String(body.category || "other") as
    | "billing"
    | "technical"
    | "onboarding"
    | "other";

  if (!subject || !message) {
    return NextResponse.json(
      { error: "Subject and message are required." },
      { status: 400 }
    );
  }

  const allowed = ["billing", "technical", "onboarding", "other"] as const;
  if (!allowed.includes(category)) {
    return NextResponse.json({ error: "Invalid category." }, { status: 400 });
  }

  const ticket = await createTicket({
    userId: user.id,
    subject,
    category,
    body: message
  });

  return NextResponse.json({ ok: true, ticket });
}
