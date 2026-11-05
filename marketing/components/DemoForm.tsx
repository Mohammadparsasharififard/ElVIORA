"use client";

import { FormEvent, useState } from "react";

const roles = [
  "Aesthetic physician",
  "Dermatologist",
  "Plastic surgeon",
  "Nurse injector / PA",
  "Clinic owner / manager",
  "Other"
];

type Status = "idle" | "loading" | "success" | "error";

export function DemoForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");

    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());

    try {
      const res = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; mailto?: string };

      if (!res.ok) {
        throw new Error(json.error || "Something went wrong.");
      }

      setStatus("success");
      setMessage(
        "Thank you — your demo request is received. Our team will follow up shortly."
      );
      form.reset();

      // Optional: open mailto fallback for local / no-CRM setups
      if (json.mailto && typeof window !== "undefined") {
        // Keep UX calm; only expose mailto via success note if needed later.
      }
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Unable to submit right now.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="mk-label" htmlFor="name">
            Full name
          </label>
          <input id="name" name="name" required className="mk-input" placeholder="Dr. Ana Reyes" />
        </div>
        <div>
          <label className="mk-label" htmlFor="clinic">
            Clinic / practice
          </label>
          <input id="clinic" name="clinic" required className="mk-input" placeholder="Maison Aesthetics" />
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="mk-label" htmlFor="email">
            Work email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            className="mk-input"
            placeholder="you@clinic.com"
          />
        </div>
        <div>
          <label className="mk-label" htmlFor="phone">
            Phone
          </label>
          <input id="phone" name="phone" type="tel" className="mk-input" placeholder="+1 …" />
        </div>
      </div>

      <div>
        <label className="mk-label" htmlFor="role">
          Role
        </label>
        <select id="role" name="role" required className="mk-input" defaultValue="">
          <option value="" disabled>
            Select your role
          </option>
          {roles.map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mk-label" htmlFor="message">
          Message
        </label>
        <textarea
          id="message"
          name="message"
          rows={4}
          className="mk-input resize-y"
          placeholder="Tell us about your consultation volume, locations, and what you want to see in the demo."
        />
      </div>

      <button type="submit" className="mk-btn-primary w-full sm:w-auto" disabled={status === "loading"}>
        {status === "loading" ? "Sending…" : "Request demo"}
      </button>

      {message && (
        <p
          className={`text-sm ${status === "error" ? "text-red-300" : "text-gold-soft"}`}
          role="status"
        >
          {message}
        </p>
      )}

      <p className="text-xs leading-relaxed text-muted">
        By submitting, you agree we may contact you about ElVIORA Studios. We never sell clinic
        contact data. Swap this endpoint for your CRM when ready.
      </p>
    </form>
  );
}
