#!/usr/bin/env bash
# Forwards Stripe test-mode webhooks to the local dev server, so checkout,
# trial and payment events reach /api/webhooks/stripe. Needs the Stripe CLI
# (brew install stripe/stripe-cli/stripe). Uses STRIPE_SECRET_KEY from
# .env.local or .env, and refuses anything but a test key.
#
# On first run it writes the CLI's signing secret to .env.local as
# STRIPE_WEBHOOK_SECRET; restart `pnpm dev` once after that.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v stripe >/dev/null; then
  echo "Stripe CLI not found. Install it: brew install stripe/stripe-cli/stripe" >&2
  exit 1
fi

read_env() {
  local name=$1 file value=""
  for file in .env.local .env; do
    [[ -f $file ]] || continue
    value=$(grep -E "^${name}=" "$file" | tail -1 | cut -d= -f2- | tr -d '"'"'"' ' || true)
    [[ -n $value ]] && { echo "$value"; return; }
  done
}

key=$(read_env STRIPE_SECRET_KEY)
if [[ ! $key =~ ^(sk|rk)_test_ ]]; then
  echo "STRIPE_SECRET_KEY in .env.local/.env must be a test key (sk_test_...)." >&2
  exit 1
fi

port=${PORT:-3000}
# The events /api/webhooks/stripe handles; keep in step with its switch.
events=checkout.session.completed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,customer.subscription.trial_will_end,invoice.paid,invoice.payment_failed,invoice.payment_action_required
secret=$(stripe listen --api-key "$key" --print-secret)
if [[ $(read_env STRIPE_WEBHOOK_SECRET) != "$secret" ]]; then
  touch .env.local
  grep -v '^STRIPE_WEBHOOK_SECRET=' .env.local > .env.local.tmp || true
  echo "STRIPE_WEBHOOK_SECRET=$secret" >> .env.local.tmp
  mv .env.local.tmp .env.local
  echo "Wrote STRIPE_WEBHOOK_SECRET to .env.local. Restart pnpm dev so it picks it up."
fi

exec stripe listen --api-key "$key" --events "$events" --forward-to "localhost:${port}/api/webhooks/stripe"
