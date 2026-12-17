import { describe, expect, it } from "vitest";
import {
  DEFAULT_PLAN,
  PLANS,
  annualSavings,
  parsePlan,
  stripeKeyMode,
  stripeKeyProblem,
  subscriptionFields,
} from "./billing";

describe("plans", () => {
  it("leads with annual and preselects it", () => {
    expect(PLANS[0].id).toBe("annual");
    expect(DEFAULT_PLAN).toBe("annual");
  });

  it("works out what annual saves over twelve months of monthly", () => {
    expect(annualSavings()).toEqual({ dollars: 24, percent: 25 });
  });
});

describe("parsePlan", () => {
  it("accepts the two plans", () => {
    expect(parsePlan("annual")).toBe("annual");
    expect(parsePlan("monthly")).toBe("monthly");
  });

  it("has no fallback, so an unchosen plan never reaches checkout", () => {
    expect(parsePlan(undefined)).toBeNull();
    expect(parsePlan("")).toBeNull();
    expect(parsePlan("weekly")).toBeNull();
    expect(parsePlan("ANNUAL")).toBeNull();
    expect(parsePlan(1)).toBeNull();
  });
});

describe("stripeKeyMode", () => {
  it("tells test keys from live ones", () => {
    expect(stripeKeyMode("sk_test_abc")).toBe("test");
    expect(stripeKeyMode("rk_test_abc")).toBe("test");
    expect(stripeKeyMode("sk_live_abc")).toBe("live");
    expect(stripeKeyMode("pk_test_abc")).toBeNull();
    expect(stripeKeyMode("")).toBeNull();
    expect(stripeKeyMode(undefined)).toBeNull();
  });
});

describe("stripeKeyProblem", () => {
  it("refuses a live key on a dev or test deploy", () => {
    expect(stripeKeyProblem("sk_live_abc", "dev")).toMatch(/live key/);
    expect(stripeKeyProblem("sk_live_abc", "test")).toMatch(/live key/);
  });

  it("allows a test key anywhere and a live key in production", () => {
    expect(stripeKeyProblem("sk_test_abc", "dev")).toBeNull();
    expect(stripeKeyProblem("sk_test_abc", null)).toBeNull();
    expect(stripeKeyProblem("sk_live_abc", null)).toBeNull();
  });

  it("reports a missing or malformed key", () => {
    expect(stripeKeyProblem(undefined, null)).toMatch(/missing/);
    expect(stripeKeyProblem("pk_test_abc", "dev")).toMatch(/missing/);
  });
});

describe("subscriptionFields", () => {
  it("maps a trialing subscription", () => {
    expect(
      subscriptionFields({ id: "sub_1", status: "trialing", customer: "cus_1", trial_end: 1_800_000_000 }),
    ).toEqual({
      stripeCustomerId: "cus_1",
      stripeSubscriptionId: "sub_1",
      subscriptionStatus: "trialing",
      trialEndsAt: new Date(1_800_000_000 * 1000),
    });
  });

  it("reads an expanded customer and clears the trial end", () => {
    const fields = subscriptionFields({ id: "sub_2", status: "past_due", customer: { id: "cus_2" }, trial_end: null });
    expect(fields.stripeCustomerId).toBe("cus_2");
    expect(fields.subscriptionStatus).toBe("past_due");
    expect(fields.trialEndsAt).toBeNull();
  });
});
