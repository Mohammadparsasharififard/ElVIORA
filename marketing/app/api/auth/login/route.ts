import { NextResponse } from "next/server";

import {
  createSessionToken,
  publicUser,
  setSessionCookie,
  verifyPassword
} from "@/lib/auth";
import { findUserByEmail } from "@/lib/store";

export async function POST(request: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
  }

  const user = await findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  setSessionCookie(createSessionToken(user.id));
  return NextResponse.json({ ok: true, user: publicUser(user) });
}
