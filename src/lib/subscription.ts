const ACTIVE_STATUSES = new Set(["trialing", "active"]);

export function hasActiveSubscription(user: {
  subscriptionStatus: string | null;
  trialEndsAt: Date | null;
}): boolean {
  if (process.env.SUBSCRIPTION_GATE_DISABLED === "true") return true;
  if (!user.subscriptionStatus) return false;
  if (ACTIVE_STATUSES.has(user.subscriptionStatus)) return true;
  return false;
}
