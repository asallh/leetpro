// Stripe's published test cards (https://docs.stripe.com/testing), with what
// each one does to a LeetPro subscription. They only work with test-mode
// keys; no real money moves.
//
// `expect` is the outcome when the card pays for a subscription straight
// away (no trial). With the 7-day trial, every card that can be attached
// starts as "trialing", and the outcome below happens when the trial ends.
// The live suite (pnpm test:stripe) checks each expectation against Stripe.

export type CardOutcome =
  /** Attaches, pays: the subscription is active. */
  | { kind: "succeeds" }
  /** Stripe refuses the card when it is saved, so no subscription starts. */
  | { kind: "declined"; code: string; declineCode?: string }
  /** Saves fine, but the payment fails: the subscription is incomplete. */
  | { kind: "charge_fails"; declineCode?: string }
  /** Saves fine, but the payment waits on 3D Secure: incomplete until the customer authenticates. */
  | { kind: "requires_action" };

export type CardGroup = "brand" | "country" | "decline" | "fraud" | "3ds";

export interface TestCard {
  number: string;
  /** Stripe's PaymentMethod id for the card, for server-side tests. */
  paymentMethod: string;
  label: string;
  group: CardGroup;
  expect: CardOutcome;
}

export const STRIPE_TEST_CARDS: readonly TestCard[] = [
  // Brands: all succeed.
  { number: "4242424242424242", paymentMethod: "pm_card_visa", label: "Visa", group: "brand", expect: { kind: "succeeds" } },
  { number: "4000056655665556", paymentMethod: "pm_card_visa_debit", label: "Visa debit", group: "brand", expect: { kind: "succeeds" } },
  { number: "5555555555554444", paymentMethod: "pm_card_mastercard", label: "Mastercard", group: "brand", expect: { kind: "succeeds" } },
  { number: "5200828282828210", paymentMethod: "pm_card_mastercard_debit", label: "Mastercard debit", group: "brand", expect: { kind: "succeeds" } },
  { number: "5105105105105100", paymentMethod: "pm_card_mastercard_prepaid", label: "Mastercard prepaid", group: "brand", expect: { kind: "succeeds" } },
  { number: "378282246310005", paymentMethod: "pm_card_amex", label: "American Express", group: "brand", expect: { kind: "succeeds" } },
  { number: "6011111111111117", paymentMethod: "pm_card_discover", label: "Discover", group: "brand", expect: { kind: "succeeds" } },
  { number: "3056930009020004", paymentMethod: "pm_card_diners", label: "Diners Club", group: "brand", expect: { kind: "succeeds" } },
  { number: "3566002020360505", paymentMethod: "pm_card_jcb", label: "JCB", group: "brand", expect: { kind: "succeeds" } },
  { number: "6200000000000005", paymentMethod: "pm_card_unionpay", label: "UnionPay", group: "brand", expect: { kind: "succeeds" } },

  // Countries: a few of LeetPro's likely markets. All succeed.
  { number: "4000001240000000", paymentMethod: "pm_card_ca", label: "Canada", group: "country", expect: { kind: "succeeds" } },
  { number: "4000008260000000", paymentMethod: "pm_card_gb", label: "United Kingdom", group: "country", expect: { kind: "succeeds" } },
  // India's rules (RBI e-mandates) need 3D Secure on recurring charges.
  { number: "4000003560000008", paymentMethod: "pm_card_in", label: "India", group: "country", expect: { kind: "requires_action" } },
  { number: "4000002760000016", paymentMethod: "pm_card_de", label: "Germany", group: "country", expect: { kind: "succeeds" } },
  { number: "4000000360000006", paymentMethod: "pm_card_au", label: "Australia", group: "country", expect: { kind: "succeeds" } },

  // Declines.
  {
    number: "4000000000000002",
    paymentMethod: "pm_card_visa_chargeDeclined",
    label: "Generic decline",
    group: "decline",
    expect: { kind: "declined", code: "card_declined", declineCode: "generic_decline" },
  },
  {
    number: "4000000000009995",
    paymentMethod: "pm_card_visa_chargeDeclinedInsufficientFunds",
    label: "Insufficient funds",
    group: "decline",
    expect: { kind: "declined", code: "card_declined", declineCode: "insufficient_funds" },
  },
  {
    number: "4000000000009987",
    paymentMethod: "pm_card_visa_chargeDeclinedLostCard",
    label: "Lost card",
    group: "decline",
    expect: { kind: "declined", code: "card_declined", declineCode: "lost_card" },
  },
  {
    number: "4000000000009979",
    paymentMethod: "pm_card_visa_chargeDeclinedStolenCard",
    label: "Stolen card",
    group: "decline",
    expect: { kind: "declined", code: "card_declined", declineCode: "stolen_card" },
  },
  {
    number: "4000000000000069",
    paymentMethod: "pm_card_chargeDeclinedExpiredCard",
    label: "Expired card",
    group: "decline",
    expect: { kind: "declined", code: "expired_card" },
  },
  {
    number: "4000000000000127",
    paymentMethod: "pm_card_chargeDeclinedIncorrectCvc",
    label: "Incorrect CVC",
    group: "decline",
    expect: { kind: "declined", code: "incorrect_cvc" },
  },
  {
    number: "4000000000000119",
    paymentMethod: "pm_card_chargeDeclinedProcessingError",
    label: "Processing error",
    group: "decline",
    expect: { kind: "declined", code: "processing_error" },
  },
  {
    number: "4000000000006975",
    paymentMethod: "pm_card_visa_chargeDeclinedVelocityLimitExceeded",
    label: "Velocity limit exceeded",
    group: "decline",
    expect: { kind: "declined", code: "card_declined", declineCode: "card_velocity_exceeded" },
  },
  {
    number: "4000000000000341",
    paymentMethod: "pm_card_chargeCustomerFail",
    label: "Saves, then every charge fails",
    group: "decline",
    expect: { kind: "charge_fails" },
  },

  // Fraud (Radar).
  {
    number: "4100000000000019",
    paymentMethod: "pm_card_radarBlock",
    label: "Always blocked by Radar",
    group: "fraud",
    // Radar lets the card be saved and blocks the payment itself.
    expect: { kind: "charge_fails", declineCode: "fraudulent" },
  },
  { number: "4000000000000101", paymentMethod: "pm_card_cvcCheckFail", label: "CVC check fails", group: "fraud", expect: { kind: "succeeds" } },
  { number: "4000000000000036", paymentMethod: "pm_card_avsZipFail", label: "Postal code check fails", group: "fraud", expect: { kind: "succeeds" } },
  { number: "4000000000009235", paymentMethod: "pm_card_riskLevelElevated", label: "Elevated risk", group: "fraud", expect: { kind: "succeeds" } },

  // 3D Secure.
  {
    number: "4000002760003184",
    paymentMethod: "pm_card_authenticationRequired",
    label: "3D Secure on every payment",
    group: "3ds",
    expect: { kind: "requires_action" },
  },
  {
    number: "4000002500003155",
    paymentMethod: "pm_card_authenticationRequiredOnSetup",
    label: "3D Secure until the card is set up",
    group: "3ds",
    expect: { kind: "requires_action" },
  },
  {
    number: "4000000000003055",
    paymentMethod: "pm_card_threeDSecureOptional",
    label: "3D Secure supported, not required",
    group: "3ds",
    expect: { kind: "succeeds" },
  },
  {
    number: "378282246310005",
    paymentMethod: "pm_card_amex_threeDSecureNotSupported",
    label: "3D Secure not supported",
    group: "3ds",
    expect: { kind: "succeeds" },
  },
];

/** The subscription status a card leaves behind when it pays with no trial. */
export function expectedSubscriptionStatus(outcome: CardOutcome): "active" | "incomplete" | null {
  switch (outcome.kind) {
    case "succeeds":
      return "active";
    case "charge_fails":
    case "requires_action":
      return "incomplete";
    case "declined":
      return null; // never gets a subscription
  }
}

/** Luhn checksum, which every real and test card number passes. */
export function passesLuhn(number: string): boolean {
  if (!/^\d{12,19}$/.test(number)) return false;
  let sum = 0;
  for (let i = 0; i < number.length; i++) {
    let digit = Number(number[number.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/** Groups a card number in fours (Amex 4-6-5) for display. */
export function formatCardNumber(number: string): string {
  if (number.length === 15) return `${number.slice(0, 4)} ${number.slice(4, 10)} ${number.slice(10)}`;
  return number.replace(/(\d{4})(?=\d)/g, "$1 ");
}
