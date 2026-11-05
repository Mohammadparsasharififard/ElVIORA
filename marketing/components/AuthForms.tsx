"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export function RegisterForm({ nextHref = "/pricing" }: { nextHref?: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Registration failed.");
      router.push(nextHref);
      router.refresh();
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Registration failed.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="mk-label" htmlFor="name">
            Full name
          </label>
          <input id="name" name="name" required className="mk-input" autoComplete="name" />
        </div>
        <div>
          <label className="mk-label" htmlFor="clinic">
            Clinic
          </label>
          <input id="clinic" name="clinic" required className="mk-input" />
        </div>
      </div>
      <div>
        <label className="mk-label" htmlFor="email">
          Work email
        </label>
        <input id="email" name="email" type="email" required className="mk-input" autoComplete="email" />
      </div>
      <div>
        <label className="mk-label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          className="mk-input"
          autoComplete="new-password"
        />
      </div>
      <button type="submit" className="mk-btn-primary w-full sm:w-auto" disabled={status === "loading"}>
        {status === "loading" ? "Creating account…" : "Create account"}
      </button>
      {message && <p className="text-sm text-red-300">{message}</p>}
      <p className="text-sm text-muted">
        Already registered?{" "}
        <Link href="/login" className="text-gold hover:text-gold-soft">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function LoginForm({ nextHref = "/account" }: { nextHref?: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Sign in failed.");
      router.push(nextHref);
      router.refresh();
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Sign in failed.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <label className="mk-label" htmlFor="email">
          Email
        </label>
        <input id="email" name="email" type="email" required className="mk-input" autoComplete="email" />
      </div>
      <div>
        <label className="mk-label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          className="mk-input"
          autoComplete="current-password"
        />
      </div>
      <button type="submit" className="mk-btn-primary w-full sm:w-auto" disabled={status === "loading"}>
        {status === "loading" ? "Signing in…" : "Sign in"}
      </button>
      {message && <p className="text-sm text-red-300">{message}</p>}
      <p className="text-sm text-muted">
        New clinic?{" "}
        <Link href="/register" className="text-gold hover:text-gold-soft">
          Create an account
        </Link>
      </p>
    </form>
  );
}
