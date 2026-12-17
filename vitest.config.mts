import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    // Live Stripe tests run separately: pnpm test:stripe.
    exclude: ["src/**/*.stripe.test.ts", "**/node_modules/**"],
    environment: "node",
  },
});
