import { getStripe } from "@/lib/stripe";
import { prisma } from "@/lib/db";
import { subscriptionFields } from "@/lib/billing";
import type Stripe from "stripe";

/** Stripe ids arrive either as a string or as an expanded object. */
function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

/**
 * Re-reads the subscription from Stripe and copies its current state onto
 * the user. Stripe doesn't promise to deliver events in order, so trusting
 * the copy inside an event could let an old "incomplete" overwrite a newer
 * "active"; the fresh read always wins.
 */
async function syncSubscription(subscriptionId: string, fallbackUserId?: string | null) {
  const sub = await getStripe().subscriptions.retrieve(subscriptionId);
  const fields = subscriptionFields(sub);
  const userId = sub.metadata.userId || fallbackUserId;

  if (userId) {
    await prisma.user.update({ where: { id: userId }, data: fields });
  } else {
    await prisma.user.updateMany({ where: { stripeSubscriptionId: sub.id }, data: fields });
  }
}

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

  switch (event.type) {
    // Checkout finished: the card was accepted and the subscription exists.
    case "checkout.session.completed": {
      const session = event.data.object;
      const subscriptionId = idOf(session.subscription);
      if (subscriptionId) await syncSubscription(subscriptionId, session.client_reference_id);
      break;
    }

    // Any change to the subscription itself: trial started or ended, plan
    // changed, past due, canceled, paused.
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
    case "customer.subscription.trial_will_end": {
      await syncSubscription(event.data.object.id);
      break;
    }

    // A charge succeeded, failed or needs 3D Secure. The subscription's
    // status (active, past_due, incomplete) records the outcome.
    case "invoice.paid":
    case "invoice.payment_failed":
    case "invoice.payment_action_required": {
      const invoice = event.data.object;
      const subscriptionId = idOf(invoice.parent?.subscription_details?.subscription);
      if (subscriptionId) await syncSubscription(subscriptionId);
      break;
    }
  }

  return new Response("ok", { status: 200 });
}
