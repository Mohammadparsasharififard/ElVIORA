"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

import { AccountShell } from "@/components/AccountShell";

type Ticket = {
  id: string;
  subject: string;
  category: string;
  status: string;
  updatedAt: string;
  messages: { id: string; author: string; body: string; createdAt: string }[];
};

export default function TicketsPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [active, setActive] = useState<Ticket | null>(null);
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/tickets");
    if (!res.ok) return;
    const json = (await res.json()) as { tickets: Ticket[] };
    setTickets(json.tickets);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function openTicket(id: string) {
    const res = await fetch(`/api/tickets/${id}`);
    if (!res.ok) return;
    const json = (await res.json()) as { ticket: Ticket };
    setActive(json.ticket);
    setCreating(false);
  }

  async function createTicket(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    try {
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      const json = (await res.json()) as { error?: string; ticket?: Ticket };
      if (!res.ok) throw new Error(json.error || "Could not create ticket.");
      e.currentTarget.reset();
      setCreating(false);
      await load();
      if (json.ticket) setActive(json.ticket);
      setStatus("idle");
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Failed.");
    }
  }

  async function reply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!active) return;
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    const res = await fetch(`/api/tickets/${active.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    if (!res.ok) return;
    const json = (await res.json()) as { ticket: Ticket };
    setActive(json.ticket);
    e.currentTarget.reset();
    await load();
  }

  return (
    <AccountShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl text-ink">Support tickets</h2>
            <p className="mt-2 text-sm text-muted">
              Billing, onboarding, and technical help for your clinic account.
            </p>
          </div>
          <button
            type="button"
            className="mk-btn-primary !py-2.5"
            onClick={() => {
              setCreating(true);
              setActive(null);
            }}
          >
            New ticket
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <ul className="space-y-2 border border-line bg-forest-deep/35 p-3">
            {tickets.length === 0 && (
              <li className="px-2 py-4 text-sm text-muted">No tickets yet.</li>
            )}
            {tickets.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => void openTicket(t.id)}
                  className={`w-full rounded-sm px-3 py-3 text-left transition ${
                    active?.id === t.id ? "bg-gold/15 text-gold" : "hover:bg-white/5 text-ink/85"
                  }`}
                >
                  <p className="text-sm font-medium">{t.subject}</p>
                  <p className="mt-1 text-[0.65rem] uppercase tracking-[0.14em] text-muted">
                    {t.status} · {t.category}
                  </p>
                </button>
              </li>
            ))}
          </ul>

          <div className="border border-line bg-forest-deep/35 p-5 sm:p-6">
            {creating && (
              <form onSubmit={createTicket} className="space-y-4">
                <h3 className="font-display text-2xl text-ink">Open a ticket</h3>
                <div>
                  <label className="mk-label" htmlFor="subject">
                    Subject
                  </label>
                  <input id="subject" name="subject" required className="mk-input" />
                </div>
                <div>
                  <label className="mk-label" htmlFor="category">
                    Category
                  </label>
                  <select id="category" name="category" className="mk-input" defaultValue="technical">
                    <option value="billing">Billing</option>
                    <option value="technical">Technical</option>
                    <option value="onboarding">Onboarding</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mk-label" htmlFor="body">
                    Message
                  </label>
                  <textarea id="body" name="body" required rows={5} className="mk-input" />
                </div>
                <button type="submit" className="mk-btn-primary" disabled={status === "loading"}>
                  {status === "loading" ? "Sending…" : "Submit ticket"}
                </button>
                {message && <p className="text-sm text-red-300">{message}</p>}
              </form>
            )}

            {!creating && !active && (
              <p className="text-sm text-muted">
                Select a ticket or create a new one. Prefer email?{" "}
                <Link href="/demo" className="text-gold hover:text-gold-soft">
                  Request a guided session
                </Link>
                .
              </p>
            )}

            {active && !creating && (
              <div className="space-y-5">
                <div>
                  <p className="mk-eyebrow">
                    {active.status} · {active.category}
                  </p>
                  <h3 className="mt-2 font-display text-2xl text-ink">{active.subject}</h3>
                  <p className="mt-1 text-xs text-muted">{active.id}</p>
                </div>
                <div className="space-y-3">
                  {active.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-sm border px-4 py-3 text-sm ${
                        m.author === "customer"
                          ? "border-line bg-forest/40 text-ink/90"
                          : "border-gold/30 bg-gold/10 text-gold-soft"
                      }`}
                    >
                      <p className="text-[0.65rem] uppercase tracking-[0.14em] text-muted">
                        {m.author} · {new Date(m.createdAt).toLocaleString()}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap leading-relaxed">{m.body}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={reply} className="space-y-3">
                  <label className="mk-label" htmlFor="reply">
                    Reply
                  </label>
                  <textarea id="reply" name="body" required rows={3} className="mk-input" />
                  <button type="submit" className="mk-btn-primary !py-2.5">
                    Send reply
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </AccountShell>
  );
}
