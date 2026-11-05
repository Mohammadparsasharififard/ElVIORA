import { NextResponse } from "next/server";

import {
  createSessionToken,
  hashPassword,
  publicUser,
  setSessionCookie
} from "@/lib/auth";
import { createUser, findUserByEmail } from "@/lib/store";

export async function POST(request: Request) {
  let body: {
    name?: string;
    clinic?: string;
    email?: string;
    password?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const name = String(body.name || "").trim();
  const clinic = String(body.clinic || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!name || !clinic || !email || password.length < 8) {
    return NextResponse.json(
      { error: "Name, clinic, email, and a password (8+ chars) are required." },
      { status: 400 }
    );
  }

  if (await findUserByEmail(email)) {
    return NextResponse.json(
      { error: "An account with this email already exists. Sign in instead." },
      { status: 409 }
    );
  }

  try {
    const user = await createUser({
      name,
      clinic,
      email,
      passwordHash: hashPassword(password)
    });
    setSessionCookie(createSessionToken(user.id));
    return NextResponse.json({ ok: true, user: publicUser(user) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Registration failed." },
      { status: 400 }
    );
  }
}
