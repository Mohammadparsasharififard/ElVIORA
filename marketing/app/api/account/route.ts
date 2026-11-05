import { NextResponse } from "next/server";

import { getSessionUser, publicUser } from "@/lib/auth";
import { daysRemaining, getSubscriptionForUser, listTicketsForUser } from "@/lib/store";
import { pricingTiers } from "@/lib/site";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const subscription = await getSubscriptionForUser(user.id);
  const tickets = await listTicketsForUser(user.id);
  const tier = subscription
    ? pricingTiers.find((t) => t.id === subscription.plan)
    : null;

  return NextResponse.json({
    user: publicUser(user),
    subscription: subscription
      ? {
          ...subscription,
          planName: tier?.name ?? subscription.plan,
          daysRemaining: daysRemaining(subscription.currentPeriodEnd),
          isActive:
            subscription.status === "active" &&
            daysRemaining(subscription.currentPeriodEnd) > 0
        }
      : null,
    tickets: tickets.map((t) => ({
      id: t.id,
      subject: t.subject,
      category: t.category,
      status: t.status,
      updatedAt: t.updatedAt,
      messageCount: t.messages.length
    }))
  });
}
