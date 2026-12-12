import Stripe from "stripe";

function createStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key, { typescript: true });
}

let _stripe: Stripe | undefined;

export function getStripe() {
  if (!_stripe) _stripe = createStripeClient();
  return _stripe;
}
