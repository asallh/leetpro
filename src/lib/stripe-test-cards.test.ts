import { describe, expect, it } from "vitest";
import { TEST_CARDS } from "./billing";
import { STRIPE_TEST_CARDS, expectedSubscriptionStatus, formatCardNumber, passesLuhn } from "./stripe-test-cards";

describe("STRIPE_TEST_CARDS", () => {
  it("are all valid card numbers", () => {
    for (const card of STRIPE_TEST_CARDS) expect(passesLuhn(card.number), card.label).toBe(true);
  });

  it("each has a PaymentMethod id and a unique one", () => {
    const ids = STRIPE_TEST_CARDS.map((c) => c.paymentMethod);
    for (const id of ids) expect(id).toMatch(/^pm_card_\w+$/);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("cover success, every decline style, 3D Secure and fraud", () => {
    const kinds = new Set(STRIPE_TEST_CARDS.map((c) => c.expect.kind));
    expect(kinds).toEqual(new Set(["succeeds", "declined", "charge_fails", "requires_action"]));
    const groups = new Set(STRIPE_TEST_CARDS.map((c) => c.group));
    expect(groups).toEqual(new Set(["brand", "country", "decline", "fraud", "3ds"]));
  });

  it("include the cards the subscribe page lists", () => {
    const numbers = new Set(STRIPE_TEST_CARDS.map((c) => c.number));
    for (const card of TEST_CARDS) expect(numbers.has(card.number.replaceAll(" ", "")), card.number).toBe(true);
  });
});

describe("expectedSubscriptionStatus", () => {
  it("maps outcomes to what the subscription ends up as", () => {
    expect(expectedSubscriptionStatus({ kind: "succeeds" })).toBe("active");
    expect(expectedSubscriptionStatus({ kind: "charge_fails" })).toBe("incomplete");
    expect(expectedSubscriptionStatus({ kind: "requires_action" })).toBe("incomplete");
    expect(expectedSubscriptionStatus({ kind: "declined", code: "card_declined" })).toBeNull();
  });
});

describe("passesLuhn", () => {
  it("rejects a mistyped number and non-digits", () => {
    expect(passesLuhn("4242424242424241")).toBe(false);
    expect(passesLuhn("4242 4242 4242 4242")).toBe(false);
    expect(passesLuhn("")).toBe(false);
  });
});

describe("formatCardNumber", () => {
  it("groups in fours, and Amex 4-6-5", () => {
    expect(formatCardNumber("4242424242424242")).toBe("4242 4242 4242 4242");
    expect(formatCardNumber("378282246310005")).toBe("3782 822463 10005");
  });
});
