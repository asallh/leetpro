# Testing payments with Stripe test mode

Test mode uses Stripe's fake card numbers, so nothing real is charged. The
keys in `.env` are already test keys (`sk_test_`); the app refuses a live key
whenever `ENV=DEV` or `ENV=TEST`.

## One-time setup

1. Install the Stripe CLI:

   ```bash
   brew install stripe/stripe-cli/stripe
   ```

2. Start the app, and in a second terminal forward webhooks to it:

   ```bash
   pnpm dev
   ```

   ```bash
   pnpm stripe:listen
   ```

   The first run writes `STRIPE_WEBHOOK_SECRET` to `.env.local`. Restart
   `pnpm dev` once so it picks the secret up. Keep `stripe:listen` running
   while you test: without it, checkout succeeds in Stripe but the app never
   hears about it and keeps sending you back to /subscribe.

   `stripe:listen` signs in with `STRIPE_SECRET_KEY`, so you don't need
   `stripe login`. To run other CLI commands, such as `stripe trigger`, run
   `stripe login` once or add `--api-key sk_test_...` to the command.

3. If `.env` has `SUBSCRIPTION_GATE_DISABLED=true`, the app never sends you
   to /subscribe. Open http://localhost:3000/subscribe yourself, or set it
   to `false` in `.env.local` to test the whole gate.

## Test cards

On /subscribe in a dev or test environment, a panel under the plan card lists
these. Use any future expiry date, any 3-digit CVC and any postcode.

| Card | What happens | What to check in LeetPro |
| --- | --- | --- |
| `4242 4242 4242 4242` | Accepted; the 7-day trial starts | Lands on /dashboard; Settings shows Trialing |
| `4000 0025 0000 3155` | Asks for 3D Secure; pass or fail it in the popup | Pass: same as 4242. Fail: stays on Stripe checkout with an error |
| `4000 0000 0000 9995` | Declined at checkout (insufficient funds) | Stripe shows the error; no subscription is created |
| `4000 0000 0000 0002` | Declined at checkout (generic decline) | Same as above |
| `4000 0000 0000 0341` | Accepted now, declined when the trial ends | After the trial (see test clocks), status goes to Past due and the app locks |

More are listed at https://docs.stripe.com/testing.

To start over with the same LeetPro account, cancel the subscription in the
Stripe dashboard (or from Settings → Manage subscription) and go back to
/subscribe.

## Automated suites

Two suites cover the cards on Stripe's testing page
(https://docs.stripe.com/testing). The cards and what each should do are
listed once, in `src/lib/stripe-test-cards.ts`.

- **`pnpm test`** (offline, part of the normal run).
  `src/lib/stripe-webhook.test.ts` feeds each card's outcome through the
  webhook code with a fake Stripe and database. It checks that only a card
  that paid lets the user in, and that trial end, failed renewals,
  cancellation, pausing, late events and forged signatures are handled.
  `stripe-test-cards.test.ts` checks the card list itself.
- **`pnpm test:stripe`** (live, about 40 seconds). `src/lib/stripe-payments.stripe.test.ts`
  sends every card to Stripe test mode with `STRIPE_SECRET_KEY`, which must
  be a test key or the suite is skipped. For each card it creates a real
  subscription, checks the result (paid, declined with the right code,
  waiting on 3D Secure, or charge failed), then runs it through the app's
  webhook code. It also starts two trials, and moves a test clock past the
  trial end to check that a failing card goes `past_due`. Every customer it
  creates is deleted at the end. Leftovers from a crashed run carry the
  metadata `leetproTestSuite`.

What the live suite showed that the docs don't say up front:

| Card | Outcome on a subscription |
| --- | --- |
| Brands, most countries, CVC/postal check fails, elevated risk, 3DS optional | Paid; `active` |
| Generic, insufficient funds, lost, stolen, expired, incorrect CVC, processing error, velocity | Refused when the card is saved; no subscription |
| `4000 0000 0000 0341`, `4100 0000 0000 0019` (Radar block) | Card saves, payment fails (Radar: `fraudulent`); `incomplete` |
| `4000 0027 6000 3184`, `4000 0025 0000 3155`, India `4000 0035 6000 0008` | Payment waits on 3D Secure; `incomplete` |

With the 7-day trial, every card that can be saved starts as `trialing`.
The outcome above happens when the trial ends: a failed payment then gives
`past_due`.

## Testing what happens after the trial

The trial lasts 7 days, so the first real charge, and the declines and
renewals after it, need Stripe test clocks to move time forward:

1. In the Stripe dashboard (test mode), open Billing → Test clocks and
   create a clock.
2. Add a customer to the clock, then create a subscription for that customer
   on the monthly or annual price with a 7-day trial. Under the subscription's
   metadata, add `userId` set to your LeetPro user id (from Prisma Studio,
   `pnpm db:studio`) so the webhook knows which account it belongs to.
3. Advance the clock past the trial end. Stripe charges the card and sends
   `invoice.paid` or `invoice.payment_failed`, then a
   `customer.subscription.updated` with the new status.

## Events the app handles

`src/app/api/webhooks/stripe/route.ts` re-reads the subscription from Stripe
on each of these and saves its status, so the order events arrive in doesn't
matter:

- `checkout.session.completed`
- `customer.subscription.created`, `.updated`, `.deleted`, `.paused`,
  `.resumed`, `.trial_will_end`
- `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`

The app lets a user in while the status is `trialing` or `active`
(`src/lib/subscription.ts`). `past_due`, `incomplete`, `canceled`, `unpaid`
and `paused` send them to /subscribe.

## Plans

/subscribe asks the user to choose a plan before checkout. Annual is listed
first and preselected, labelled with its saving (25%, $24 a year) and its
monthly equivalent ($6/mo against $8/mo). The checkout route rejects a
request that doesn't name `annual` or `monthly`, so nobody reaches Stripe
without a chosen plan.
