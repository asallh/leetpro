import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getStripe } from "@/lib/stripe";
import { parsePlan, TRIAL_DAYS, type Plan } from "@/lib/billing";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const PRICE_IDS: Record<Plan, string | undefined> = {
  monthly: process.env.STRIPE_MONTHLY_PRICE_ID,
  annual: process.env.STRIPE_ANNUAL_PRICE_ID,
};

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { plan?: unknown };
  const plan = parsePlan(body.plan);
  if (!plan) {
    return NextResponse.json({ error: "Choose the annual or monthly plan first." }, { status: 400 });
  }
  const priceId = PRICE_IDS[plan];
  if (!priceId) {
    return NextResponse.json({ error: "Price not configured" }, { status: 500 });
  }

  const { user } = session;
  const { stripeCustomerId } = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { stripeCustomerId: true },
  });
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  const checkoutSession = await getStripe().checkout.sessions.create({
    mode: "subscription",
    // Reuse the customer from an earlier checkout so retrying (or testing
    // card after card) doesn't pile up duplicate customers in Stripe.
    ...(stripeCustomerId ? { customer: stripeCustomerId } : { customer_email: user.email }),
    client_reference_id: user.id,
    metadata: { userId: user.id, plan },
    // Collect a card even though the trial is free, so the subscription
    // can bill when the trial ends.
    payment_method_collection: "always",
    subscription_data: {
      trial_period_days: TRIAL_DAYS,
      metadata: { userId: user.id, plan },
    },
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${appUrl}/dashboard?subscription=success`,
    cancel_url: `${appUrl}/subscribe?canceled=true`,
  });

  return NextResponse.json({ url: checkoutSession.url });
}
