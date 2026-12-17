import Stripe from "stripe";
import { envPill } from "@/lib/app-env";
import { stripeKeyProblem } from "@/lib/billing";

function createStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  // Refuses a live key on a dev or test deploy, where people pay with
  // Stripe's fake cards.
  const problem = stripeKeyProblem(key, envPill());
  if (problem) throw new Error(problem);
  return new Stripe(key!, { typescript: true });
}

let _stripe: Stripe | undefined;

export function getStripe() {
  if (!_stripe) _stripe = createStripeClient();
  return _stripe;
}
