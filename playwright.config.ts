import { defineConfig, devices } from "@playwright/test";

// Same values as `.env.local`, so the tests know which keys are real. A value
// already in the environment wins, so CI can pass its own placeholders.
try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local (a fresh clone or CI): the tests that need live services skip.
}

// Another port lets the tests run next to a `npm run dev` that already uses 3000.
const port = process.env.E2E_PORT ?? "3000";
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  // The authenticated flow is one story told in order, so files run one after the other.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // CI tests the production build (a step before `npm run test:e2e` builds it).
    // Locally, `npm run dev` already serves port 3000 and is reused.
    command: process.env.CI ? `npm run start -- --port ${port}` : `npx next dev --port ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
