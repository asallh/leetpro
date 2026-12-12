// Live Stripe test-mode suite: pnpm test:stripe. Sends every card in
// src/lib/stripe-test-cards.ts to Stripe with STRIPE_SECRET_KEY (a test key
// only) and checks what each does to a subscription. Kept out of pnpm test
// because it needs the network and a Stripe account.
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";

config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.stripe.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 60_000,
    maxConcurrency: 4,
  },
});
