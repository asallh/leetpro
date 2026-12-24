// What a Stripe webhook does to the user row, with Stripe and the database
// passed in so tests can drive every event without either.

import type Stripe from "stripe";
import { subscriptionFields, type SubscriptionLike } from "@/lib/billing";

type UserFields = ReturnType<typeof subscriptionFields>;

export interface WebhookDeps {
  /** Reads the subscription's current state from Stripe. */
  retrieveSubscription(id: string): Promise<SubscriptionLike & { metadata: Record<string, string> }>;
  updateUser(userId: string, fields: UserFields): Promise<void>;
  updateUsersBySubscription(subscriptionId: string, fields: UserFields): Promise<void>;
}

/** The events the webhook acts on; `pnpm stripe:listen` forwards these. */
export const HANDLED_EVENTS = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.trial_will_end",
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.payment_action_required",
] as const;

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
async function syncSubscription(deps: WebhookDeps, subscriptionId: string, fallbackUserId?: string | null) {
  const sub = await deps.retrieveSubscription(subscriptionId);
  const fields = subscriptionFields(sub);
  const userId = sub.metadata.userId || fallbackUserId;
  if (userId) await deps.updateUser(userId, fields);
  else await deps.updateUsersBySubscription(sub.id, fields);
}

/** The subscription an event is about, and the user it names, if any. */
export function subscriptionForEvent(event: Stripe.Event): { subscriptionId: string; userId?: string | null } | null {
  switch (event.type) {
    // Checkout finished: the card was accepted and the subscription exists.
    case "checkout.session.completed": {
      const id = idOf(event.data.object.subscription);
      return id ? { subscriptionId: id, userId: event.data.object.client_reference_id } : null;
    }

    // Any change to the subscription itself: trial started or ended, plan
    // changed, past due, canceled, paused.
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
    case "customer.subscription.trial_will_end":
      return { subscriptionId: event.data.object.id };

    // A charge succeeded, failed or needs 3D Secure. The subscription's
    // status (active, past_due, incomplete) records the outcome.
    case "invoice.paid":
    case "invoice.payment_failed":
    case "invoice.payment_action_required": {
      const id = idOf(event.data.object.parent?.subscription_details?.subscription);
      return id ? { subscriptionId: id } : null;
    }

    default:
      return null;
  }
}

/** Applies one verified event. Returns whether it changed anything. */
export async function handleStripeEvent(event: Stripe.Event, deps: WebhookDeps): Promise<boolean> {
  const target = subscriptionForEvent(event);
  if (!target) return false;
  await syncSubscription(deps, target.subscriptionId, target.userId);
  return true;
}
