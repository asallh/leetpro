// Live suite: pnpm test:stripe. Each Stripe test card pays for a real
// test-mode subscription, and the result goes through the same webhook
// code the app runs. Needs a test key (sk_test_...) and the price ids in
// .env; refuses a live key. Every customer it makes is deleted afterwards.

import Stripe from "stripe";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { stripeKeyMode, subscriptionFields } from "./billing";
import { STRIPE_TEST_CARDS, expectedSubscriptionStatus, type TestCard } from "./stripe-test-cards";
import { handleStripeEvent, type WebhookDeps } from "./stripe-webhook";
import { hasActiveSubscription } from "./subscription";

const key = process.env.STRIPE_SECRET_KEY;
const price = process.env.STRIPE_MONTHLY_PRICE_ID;
const ready = stripeKeyMode(key) === "test" && !!price;

if (!ready) {
  console.warn("[test:stripe] skipped: needs a test STRIPE_SECRET_KEY (sk_test_...) and STRIPE_MONTHLY_PRICE_ID in .env");
}

const stripe = ready ? new Stripe(key!) : (undefined as unknown as Stripe);
const RUN = `suite-${Date.now()}`;
const customers: string[] = [];

/** A fresh test customer, tagged so a crashed run can be found and cleaned up. */
async function newCustomer(card: TestCard) {
  const customer = await stripe.customers.create({
    email: `stripe-suite+${card.paymentMethod}@leetpro.test`,
    metadata: { leetproTestSuite: RUN },
  });
  customers.push(customer.id);
  return customer.id;
}

/**
 * Saves the card on the customer, as Checkout does. Returns the error Stripe
 * gave instead, if it refused the card.
 */
async function attach(card: TestCard, customer: string): Promise<{ pm?: string; error?: Stripe.errors.StripeError }> {
  try {
    const pm = await stripe.paymentMethods.attach(card.paymentMethod, { customer });
    await stripe.customers.update(customer, { invoice_settings: { default_payment_method: pm.id } });
    return { pm: pm.id };
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError) return { error };
    throw error;
  }
}

/** Runs one event through the app's webhook code against real Stripe, with an in-memory user row. */
async function throughWebhook(subscriptionId: string) {
  const saved: ReturnType<typeof subscriptionFields>[] = [];
  const deps: WebhookDeps = {
    retrieveSubscription: (id) => stripe.subscriptions.retrieve(id),
    updateUser: async (_userId, fields) => void saved.push(fields),
    updateUsersBySubscription: async (_id, fields) => void saved.push(fields),
  };
  const event = { type: "customer.subscription.updated", data: { object: { id: subscriptionId } } } as unknown as Stripe.Event;
  await handleStripeEvent(event, deps);
  return saved.at(-1)!;
}

beforeEach(() => {
  vi.stubEnv("SUBSCRIPTION_GATE_DISABLED", "");
});

afterAll(async () => {
  if (!ready) return;
  // Deleting a customer cancels its subscriptions too.
  await Promise.allSettled(customers.map((id) => stripe.customers.del(id)));
});

describe.skipIf(!ready)("Stripe test cards paying for a subscription (no trial)", () => {
  it.concurrent.each(STRIPE_TEST_CARDS.map((card) => [`${card.label} (${card.paymentMethod})`, card] as const))(
    "%s",
    async (_name, card) => {
      const customer = await newCustomer(card);
      const { error } = await attach(card, customer);

      if (card.expect.kind === "declined") {
        expect(error, "Stripe should refuse this card").toBeDefined();
        expect(error!.code).toBe(card.expect.code);
        if (card.expect.declineCode) expect(error!.decline_code).toBe(card.expect.declineCode);
        return;
      }
      expect(error?.message, "Stripe should accept this card").toBeUndefined();

      const sub = await stripe.subscriptions.create({
        customer,
        items: [{ price: price! }],
        metadata: { userId: `${RUN}-user` },
      });
      expect(sub.status).toBe(expectedSubscriptionStatus(card.expect));

      // What happened to the first payment.
      const invoice = await stripe.invoices.retrieve(sub.latest_invoice as string, {
        expand: ["payments.data.payment.payment_intent"],
      });
      const intent = invoice.payments?.data[0]?.payment.payment_intent as Stripe.PaymentIntent | undefined;
      if (card.expect.kind === "succeeds") expect(invoice.status).toBe("paid");
      if (card.expect.kind === "requires_action") expect(intent?.status).toBe("requires_action");
      if (card.expect.kind === "charge_fails") {
        expect(intent?.status).toBe("requires_payment_method");
        expect(intent?.last_payment_error?.code).toBe("card_declined");
        if (card.expect.declineCode) expect(intent?.last_payment_error?.decline_code).toBe(card.expect.declineCode);
      }

      const fields = await throughWebhook(sub.id);
      expect(fields.subscriptionStatus).toBe(sub.status);
      expect(fields.stripeCustomerId).toBe(customer);
      // The app lets someone in only when their card actually paid.
      expect(hasActiveSubscription(fields)).toBe(card.expect.kind === "succeeds");
    },
  );
});

describe.skipIf(!ready)("with the 7-day trial, as Checkout creates it", () => {
  it.concurrent.each([
    ["a good card", STRIPE_TEST_CARDS.find((c) => c.paymentMethod === "pm_card_visa")!],
    ["a card that fails on its first charge", STRIPE_TEST_CARDS.find((c) => c.paymentMethod === "pm_card_chargeCustomerFail")!],
  ])("%s starts trialing with access; nothing is charged yet", async (_name, card) => {
    const customer = await newCustomer(card);
    const { error } = await attach(card, customer);
    expect(error).toBeUndefined();

    const sub = await stripe.subscriptions.create({
      customer,
      items: [{ price: price! }],
      trial_period_days: 7,
      metadata: { userId: `${RUN}-user` },
    });
    expect(sub.status).toBe("trialing");

    const fields = await throughWebhook(sub.id);
    expect(fields.subscriptionStatus).toBe("trialing");
    expect(fields.trialEndsAt!.getTime()).toBeGreaterThan(Date.now() + 6 * 86_400_000);
    expect(hasActiveSubscription(fields)).toBe(true);
  });

  it("the failing card goes past_due when the trial ends (test clock)", async () => {
    const card = STRIPE_TEST_CARDS.find((c) => c.paymentMethod === "pm_card_chargeCustomerFail")!;
    const now = Math.floor(Date.now() / 1000);
    const clock = await stripe.testHelpers.testClocks.create({ frozen_time: now, name: RUN });
    try {
      const customer = await stripe.customers.create({ test_clock: clock.id, metadata: { leetproTestSuite: RUN } });
      const pm = await stripe.paymentMethods.attach(card.paymentMethod, { customer: customer.id });
      await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: pm.id } });
      const sub = await stripe.subscriptions.create({
        customer: customer.id,
        items: [{ price: price! }],
        trial_period_days: 7,
        metadata: { userId: `${RUN}-user` },
      });

      await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: now + 8 * 86_400 });
      // The clock advances in the background; wait until it has finished.
      for (let i = 0; i < 45; i++) {
        if ((await stripe.testHelpers.testClocks.retrieve(clock.id)).status === "ready") break;
        await new Promise((r) => setTimeout(r, 2000));
      }
      expect((await stripe.subscriptions.retrieve(sub.id)).status).toBe("past_due");

      const fields = await throughWebhook(sub.id);
      expect(fields.subscriptionStatus).toBe("past_due");
      expect(hasActiveSubscription(fields)).toBe(false);
    } finally {
      // Deleting the clock deletes its customer and subscription.
      await stripe.testHelpers.testClocks.del(clock.id);
    }
  }, 120_000);
});
