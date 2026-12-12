// Pure billing logic: plans, test-mode detection and mapping Stripe
// subscriptions onto the user row. No Stripe client or database here, so it
// can be unit tested; the routes under src/app/api do the I/O.

export type Plan = "annual" | "monthly";

export interface PlanInfo {
  id: Plan;
  label: string;
  /** What the card is charged each billing period, in whole dollars. */
  price: number;
  period: "year" | "month";
  /** The price spread over a month, for comparing plans. */
  perMonth: number;
}

export const TRIAL_DAYS = 7;

/** Annual first: it is the plan the subscribe page leads with. */
export const PLANS: readonly PlanInfo[] = [
  { id: "annual", label: "Annual", price: 72, period: "year", perMonth: 6 },
  { id: "monthly", label: "Monthly", price: 8, period: "month", perMonth: 8 },
];

export const DEFAULT_PLAN: Plan = "annual";

export function planInfo(plan: Plan): PlanInfo {
  return PLANS.find((p) => p.id === plan)!;
}

/** Dollars an annual subscriber saves over twelve months of monthly. */
export function annualSavings(): { dollars: number; percent: number } {
  const monthlyYear = planInfo("monthly").price * 12;
  const annual = planInfo("annual").price;
  const dollars = monthlyYear - annual;
  return { dollars, percent: Math.round((dollars / monthlyYear) * 100) };
}

/**
 * The plan a checkout request names, or null. There is deliberately no
 * fallback: a request that doesn't say which plan never reaches Stripe, so
 * nobody is billed for a plan they didn't pick.
 */
export function parsePlan(value: unknown): Plan | null {
  return value === "annual" || value === "monthly" ? value : null;
}

export type StripeKeyMode = "test" | "live" | null;

/** Whether a Stripe secret or restricted key is a test-mode or live key. */
export function stripeKeyMode(key: string | undefined): StripeKeyMode {
  if (!key) return null;
  if (/^(sk|rk)_test_/.test(key)) return "test";
  if (/^(sk|rk)_live_/.test(key)) return "live";
  return null;
}

/**
 * Why this key must not be used in this environment, or null if it's fine.
 * A pre-release deploy (ENV=dev or ENV=test) must never hold a live key,
 * so testing with fake cards can't touch real money by accident.
 */
export function stripeKeyProblem(key: string | undefined, envPill: "dev" | "test" | null): string | null {
  const mode = stripeKeyMode(key);
  if (!mode) return "STRIPE_SECRET_KEY is missing or not a Stripe secret key";
  if (envPill && mode === "live") {
    return `STRIPE_SECRET_KEY is a live key but ENV=${envPill}; use a test key (sk_test_...)`;
  }
  return null;
}

/** Stripe's published test cards, shown on the subscribe page in test mode. */
export const TEST_CARDS = [
  { number: "4242 4242 4242 4242", outcome: "Succeeds; trial starts, charged when it ends" },
  { number: "4000 0025 0000 3155", outcome: "Asks for 3D Secure authentication" },
  { number: "4000 0000 0000 9995", outcome: "Declined at checkout (insufficient funds)" },
  { number: "4000 0000 0000 0341", outcome: "Accepted now, declined when the trial ends" },
] as const;

/** The fields of a Stripe subscription this app reads. */
export interface SubscriptionLike {
  id: string;
  status: string;
  customer: string | { id: string };
  trial_end: number | null;
}

/** The user columns a Stripe subscription sets. */
export function subscriptionFields(sub: SubscriptionLike) {
  return {
    stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    stripeSubscriptionId: sub.id,
    subscriptionStatus: sub.status,
    trialEndsAt: sub.trial_end ? new Date(sub.trial_end * 1000) : null,
  };
}
