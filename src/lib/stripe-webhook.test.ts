import { readFileSync } from "node:fs";
import Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasActiveSubscription } from "./subscription";
import { STRIPE_TEST_CARDS, expectedSubscriptionStatus } from "./stripe-test-cards";
import { HANDLED_EVENTS, handleStripeEvent, subscriptionForEvent, type WebhookDeps } from "./stripe-webhook";

const USER = "user_1";
const SUB = "sub_1";

/** A fake Stripe + database: Stripe reports `status`, saved rows land in `saved`. */
function fakeDeps(status: string, opts: { metadataUserId?: string; trialEnd?: number | null } = {}) {
  const saved: { by: "user" | "subscription"; key: string; fields: Parameters<WebhookDeps["updateUser"]>[1] }[] = [];
  const deps: WebhookDeps = {
    retrieveSubscription: vi.fn(async (id: string) => ({
      id,
      status,
      customer: "cus_1",
      trial_end: opts.trialEnd ?? null,
      metadata: (opts.metadataUserId === undefined
        ? { userId: USER }
        : opts.metadataUserId
          ? { userId: opts.metadataUserId }
          : {}) as Record<string, string>,
    })),
    updateUser: vi.fn(async (key, fields) => void saved.push({ by: "user", key, fields })),
    updateUsersBySubscription: vi.fn(async (key, fields) => void saved.push({ by: "subscription", key, fields })),
  };
  return { deps, saved };
}

function event(type: string, object: Record<string, unknown>): Stripe.Event {
  return { id: "evt_1", object: "event", type, data: { object } } as unknown as Stripe.Event;
}

const subscriptionEvent = (type: string, status = "incomplete") => event(type, { id: SUB, object: "subscription", status });
const invoiceEvent = (type: string) =>
  event(type, { id: "in_1", object: "invoice", parent: { subscription_details: { subscription: SUB } } });
const checkoutCompleted = (subscription: string | null = SUB) =>
  event("checkout.session.completed", { id: "cs_1", object: "checkout.session", subscription, client_reference_id: USER });

/** The events Stripe sends when a card pays for a new subscription with no trial. */
function eventsForOutcome(kind: string): Stripe.Event[] {
  switch (kind) {
    case "succeeds":
      return [subscriptionEvent("customer.subscription.created"), invoiceEvent("invoice.paid"), checkoutCompleted()];
    case "charge_fails":
      return [subscriptionEvent("customer.subscription.created"), invoiceEvent("invoice.payment_failed")];
    case "requires_action":
      return [subscriptionEvent("customer.subscription.created"), invoiceEvent("invoice.payment_action_required")];
    default:
      return [];
  }
}

beforeEach(() => {
  vi.stubEnv("SUBSCRIPTION_GATE_DISABLED", "");
});

describe("each Stripe test card, through the webhook", () => {
  const payable = STRIPE_TEST_CARDS.filter((card) => card.expect.kind !== "declined");

  it.each(payable.map((card) => [card.label, card] as const))("%s", async (_label, card) => {
    const status = expectedSubscriptionStatus(card.expect)!;
    const { deps, saved } = fakeDeps(status);

    for (const e of eventsForOutcome(card.expect.kind)) await handleStripeEvent(e, deps);

    expect(saved.length).toBeGreaterThan(0);
    for (const row of saved) {
      expect(row).toMatchObject({ by: "user", key: USER, fields: { subscriptionStatus: status, stripeSubscriptionId: SUB } });
    }
    const last = saved.at(-1)!.fields;
    // Only a card that actually paid lets the user in.
    expect(hasActiveSubscription(last)).toBe(card.expect.kind === "succeeds");
  });

  it("a declined card never creates a subscription, so no event touches the user", () => {
    const declined = STRIPE_TEST_CARDS.filter((card) => card.expect.kind === "declined");
    expect(declined.length).toBeGreaterThan(0);
    for (const card of declined) expect(eventsForOutcome(card.expect.kind)).toEqual([]);
  });
});

describe("the subscription lifecycle with the 7-day trial", () => {
  const trialEnd = 1_800_000_000;

  it("starts trialing with access and saves when the trial ends", async () => {
    const { deps, saved } = fakeDeps("trialing", { trialEnd });
    await handleStripeEvent(subscriptionEvent("customer.subscription.created", "trialing"), deps);
    expect(saved[0].fields).toEqual({
      stripeCustomerId: "cus_1",
      stripeSubscriptionId: SUB,
      subscriptionStatus: "trialing",
      trialEndsAt: new Date(trialEnd * 1000),
    });
    expect(hasActiveSubscription(saved[0].fields)).toBe(true);
  });

  it.each([
    ["the first charge after the trial succeeds", "invoice.paid", "active", true],
    ["the first charge after the trial fails (4000 0000 0000 0341)", "invoice.payment_failed", "past_due", false],
    ["a renewal needs 3D Secure", "invoice.payment_action_required", "past_due", false],
  ])("%s", async (_label, type, status, access) => {
    const { deps, saved } = fakeDeps(status);
    await handleStripeEvent(invoiceEvent(type), deps);
    expect(saved[0].fields.subscriptionStatus).toBe(status);
    expect(hasActiveSubscription(saved[0].fields)).toBe(access);
  });

  it.each([
    ["customer.subscription.deleted", "canceled"],
    ["customer.subscription.paused", "paused"],
    ["customer.subscription.updated", "unpaid"],
  ])("%s leaving the subscription %s locks the user out", async (type, status) => {
    const { deps, saved } = fakeDeps(status);
    await handleStripeEvent(subscriptionEvent(type, status), deps);
    expect(saved[0].fields.subscriptionStatus).toBe(status);
    expect(hasActiveSubscription(saved[0].fields)).toBe(false);
  });

  it("resuming a paused subscription lets the user back in", async () => {
    const { deps, saved } = fakeDeps("active");
    await handleStripeEvent(subscriptionEvent("customer.subscription.resumed", "paused"), deps);
    expect(hasActiveSubscription(saved[0].fields)).toBe(true);
  });
});

describe("handleStripeEvent", () => {
  it("saves Stripe's current status, not the stale copy inside a late event", async () => {
    const { deps, saved } = fakeDeps("active");
    await handleStripeEvent(subscriptionEvent("customer.subscription.updated", "incomplete"), deps);
    expect(saved[0].fields.subscriptionStatus).toBe("active");
  });

  it("finds the user by subscription when Stripe has no userId on it", async () => {
    const { deps, saved } = fakeDeps("past_due", { metadataUserId: "" });
    await handleStripeEvent(invoiceEvent("invoice.payment_failed"), deps);
    expect(saved).toEqual([expect.objectContaining({ by: "subscription", key: SUB })]);
  });

  it("falls back to checkout's client_reference_id", async () => {
    const { deps, saved } = fakeDeps("trialing", { metadataUserId: "" });
    await handleStripeEvent(checkoutCompleted(), deps);
    expect(saved).toEqual([expect.objectContaining({ by: "user", key: USER })]);
  });

  it("ignores a checkout without a subscription, invoices without one, and unknown events", async () => {
    const { deps, saved } = fakeDeps("active");
    expect(await handleStripeEvent(checkoutCompleted(null), deps)).toBe(false);
    expect(await handleStripeEvent(event("invoice.paid", { id: "in_2", parent: null }), deps)).toBe(false);
    expect(await handleStripeEvent(event("charge.refunded", { id: "ch_1" }), deps)).toBe(false);
    expect(saved).toEqual([]);
    expect(deps.retrieveSubscription).not.toHaveBeenCalled();
  });

  it("handles every event it lists", () => {
    for (const type of HANDLED_EVENTS) {
      const e = type.startsWith("invoice.")
        ? invoiceEvent(type)
        : type === "checkout.session.completed"
          ? checkoutCompleted()
          : subscriptionEvent(type);
      expect(subscriptionForEvent(e), type).toMatchObject({ subscriptionId: SUB });
    }
  });

  it("is forwarded every event it handles by pnpm stripe:listen", () => {
    const script = readFileSync(new URL("../../scripts/stripe-listen.sh", import.meta.url), "utf8");
    const forwarded = script.match(/^events=(.+)$/m)?.[1].split(",") ?? [];
    expect([...forwarded].sort()).toEqual([...HANDLED_EVENTS].sort());
  });
});

describe("webhook signatures", () => {
  const stripe = new Stripe("sk_test_unit");
  const secret = "whsec_unit";
  const payload = JSON.stringify(subscriptionEvent("customer.subscription.updated"));

  it("accepts an event signed with the webhook secret", () => {
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(stripe.webhooks.constructEvent(payload, header, secret).type).toBe("customer.subscription.updated");
  });

  it("rejects a forged signature or a tampered body", () => {
    const forged = stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_attacker" });
    expect(() => stripe.webhooks.constructEvent(payload, forged, secret)).toThrow();
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(() => stripe.webhooks.constructEvent(payload.replace("incomplete", "active"), header, secret)).toThrow();
  });
});
