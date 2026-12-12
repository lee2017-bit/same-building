import { defineConfig, devices } from "@playwright/test";

// Runs against the dev server that `aws amplifygen3 local run` starts (port 3000 by default),
// so the app talks to the local backend. Start the stack first; this config starts nothing.
// Use `localhost`, not 127.0.0.1: the local backend's session cookie is for localhost.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 5 * 60 * 1000,
  expect: { timeout: 30_000 },
  reporter: [["list"]],
  outputDir: "test-results",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    navigationTimeout: 90_000,
    actionTimeout: 30_000,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
});
