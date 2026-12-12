import { getStripe } from "@/lib/stripe";
import { prisma } from "@/lib/db";
import { handleStripeEvent } from "@/lib/stripe-webhook";
import type Stripe from "stripe";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[stripe] STRIPE_WEBHOOK_SECRET is not set; see docs/stripe-testing.md");
    return new Response("Webhook secret not configured", { status: 500 });
  }

  const body = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return new Response("Missing stripe-signature header", { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  await handleStripeEvent(event, {
    retrieveSubscription: (id) => getStripe().subscriptions.retrieve(id),
    // updateMany, not update: the user may have deleted their account since
    // Stripe sent the event. update throws on a missing row, the route
    // answers 500, and Stripe retries the event for days.
    updateUser: async (userId, data) => {
      await prisma.user.updateMany({ where: { id: userId }, data });
    },
    updateUsersBySubscription: async (subscriptionId, data) => {
      await prisma.user.updateMany({ where: { stripeSubscriptionId: subscriptionId }, data });
    },
  });

  return new Response("ok", { status: 200 });
}
