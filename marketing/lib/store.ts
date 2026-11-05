import { randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";

import type { PlanId } from "./site";

export type UserRecord = {
  id: string;
  email: string;
  name: string;
  clinic: string;
  passwordHash: string;
  createdAt: string;
};

export type SubscriptionRecord = {
  id: string;
  userId: string;
  plan: PlanId;
  status: "active" | "past_due" | "canceled";
  seats: number;
  amountUsd: number;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  paymentMethodLast4?: string;
  updatedAt: string;
};

export type TicketStatus = "open" | "in_progress" | "resolved";

export type TicketMessage = {
  id: string;
  author: "customer" | "support";
  body: string;
  createdAt: string;
};

export type TicketRecord = {
  id: string;
  userId: string;
  subject: string;
  category: "billing" | "technical" | "onboarding" | "other";
  status: TicketStatus;
  messages: TicketMessage[];
  createdAt: string;
  updatedAt: string;
};

export type StoreData = {
  users: UserRecord[];
  subscriptions: SubscriptionRecord[];
  tickets: TicketRecord[];
};

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "store.json");

async function ensureStore(): Promise<StoreData> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(STORE_PATH, "utf8");
    return JSON.parse(raw) as StoreData;
  } catch {
    const empty: StoreData = { users: [], subscriptions: [], tickets: [] };
    await fs.writeFile(STORE_PATH, JSON.stringify(empty, null, 2), "utf8");
    return empty;
  }
}

async function writeStore(data: StoreData) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

export async function findUserByEmail(email: string) {
  const store = await ensureStore();
  return store.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
}

export async function findUserById(id: string) {
  const store = await ensureStore();
  return store.users.find((u) => u.id === id) ?? null;
}

export async function createUser(input: {
  email: string;
  name: string;
  clinic: string;
  passwordHash: string;
}) {
  const store = await ensureStore();
  if (store.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) {
    throw new Error("An account with this email already exists.");
  }
  const user: UserRecord = {
    id: randomUUID(),
    email: input.email.trim().toLowerCase(),
    name: input.name.trim(),
    clinic: input.clinic.trim(),
    passwordHash: input.passwordHash,
    createdAt: new Date().toISOString()
  };
  store.users.push(user);
  await writeStore(store);
  return user;
}

export async function getSubscriptionForUser(userId: string) {
  const store = await ensureStore();
  const subs = store.subscriptions
    .filter((s) => s.userId === userId)
    .sort((a, b) => b.currentPeriodEnd.localeCompare(a.currentPeriodEnd));
  return subs[0] ?? null;
}

export async function upsertSubscription(input: {
  userId: string;
  plan: PlanId;
  seats: number;
  amountUsd: number;
  periodDays?: number;
  paymentMethodLast4?: string;
}) {
  const store = await ensureStore();
  const now = new Date();
  const end = new Date(now);
  end.setDate(end.getDate() + (input.periodDays ?? 30));

  const existing = store.subscriptions.find(
    (s) => s.userId === input.userId && s.status === "active"
  );

  if (existing) {
    existing.plan = input.plan;
    existing.seats = input.seats;
    existing.amountUsd = input.amountUsd;
    existing.currentPeriodStart = now.toISOString();
    existing.currentPeriodEnd = end.toISOString();
    existing.paymentMethodLast4 = input.paymentMethodLast4;
    existing.updatedAt = now.toISOString();
    await writeStore(store);
    return existing;
  }

  const sub: SubscriptionRecord = {
    id: `sub_${randomUUID().slice(0, 8)}`,
    userId: input.userId,
    plan: input.plan,
    status: "active",
    seats: input.seats,
    amountUsd: input.amountUsd,
    currentPeriodStart: now.toISOString(),
    currentPeriodEnd: end.toISOString(),
    paymentMethodLast4: input.paymentMethodLast4,
    updatedAt: now.toISOString()
  };
  store.subscriptions.push(sub);
  await writeStore(store);
  return sub;
}

export async function listTicketsForUser(userId: string) {
  const store = await ensureStore();
  return store.tickets
    .filter((t) => t.userId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getTicket(id: string, userId: string) {
  const store = await ensureStore();
  const ticket = store.tickets.find((t) => t.id === id && t.userId === userId);
  return ticket ?? null;
}

export async function createTicket(input: {
  userId: string;
  subject: string;
  category: TicketRecord["category"];
  body: string;
}) {
  const store = await ensureStore();
  const now = new Date().toISOString();
  const ticket: TicketRecord = {
    id: `tkt_${randomUUID().slice(0, 8)}`,
    userId: input.userId,
    subject: input.subject.trim(),
    category: input.category,
    status: "open",
    messages: [
      {
        id: randomUUID(),
        author: "customer",
        body: input.body.trim(),
        createdAt: now
      }
    ],
    createdAt: now,
    updatedAt: now
  };
  store.tickets.push(ticket);
  await writeStore(store);
  return ticket;
}

export async function addTicketReply(input: {
  ticketId: string;
  userId: string;
  body: string;
}) {
  const store = await ensureStore();
  const ticket = store.tickets.find(
    (t) => t.id === input.ticketId && t.userId === input.userId
  );
  if (!ticket) return null;
  const now = new Date().toISOString();
  ticket.messages.push({
    id: randomUUID(),
    author: "customer",
    body: input.body.trim(),
    createdAt: now
  });
  if (ticket.status === "resolved") {
    ticket.status = "open";
  }
  ticket.updatedAt = now;
  await writeStore(store);
  return ticket;
}

export function daysRemaining(periodEndIso: string): number {
  const end = new Date(periodEndIso).getTime();
  const ms = end - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}
