import type { PostHog as PostHogNode } from "posthog-node";

let _client: PostHogNode | null = null;

function getServerClient(): PostHogNode | null {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return null;
  if (!_client) {
    // Require instead of top-level import so the client bundle never
    // pulls in posthog-node.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PostHog } = require("posthog-node") as typeof import("posthog-node");
    _client = new PostHog(key, {
      host: process.env.NEXT_PUBLIC_POSTHOG_HOST || undefined,
      flushAt: 1,
      flushInterval: 0,
    });
  }
  return _client;
}

function serverCapture(
  event: "user_signed_up" | "first_problem_logged" | "trial_converted",
  userId: string,
) {
  getServerClient()?.capture({ distinctId: userId, event });
}

export function trackSignup(userId: string) {
  serverCapture("user_signed_up", userId);
}

export function trackFirstProblem(userId: string) {
  serverCapture("first_problem_logged", userId);
}

export function trackTrialConverted(userId: string) {
  serverCapture("trial_converted", userId);
}
