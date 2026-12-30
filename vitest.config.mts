import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // convex-test runs Convex functions in the same edge runtime Convex uses.
    environment: "edge-runtime",
  },
});
