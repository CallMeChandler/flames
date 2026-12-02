import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against the local dev server + local embedded Postgres (run `pnpm db:start` and
 * `pnpm db:seed` first). Uses synthetic demo data and the mock/dev adapters only.
 */
const PORT = 3100;
// Set E2E_BASE_URL=http://localhost:3000 to run against an already-running `pnpm dev`
// (Next allows only one dev server per project directory).
const EXTERNAL = process.env.E2E_BASE_URL;
const URL = EXTERNAL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  // In CI, the "github" reporter turns each failure into a public annotation on the run.
  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],
  use: { baseURL: URL, trace: "retain-on-failure" },
  projects: [
    {
      name: "mobile-375",
      use: {
        ...devices["iPhone 13 Mini"],
        browserName: "chromium",
        viewport: { width: 375, height: 760 },
      },
    },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /(smoke|a11y)\.spec\.ts/,
    },
    // iOS Safari engine. Runs in CI (Ubuntu); WebKit needs Ubuntu system libraries, so it's
    // opt-in locally with E2E_WEBKIT=1.
    ...(process.env.CI || process.env.E2E_WEBKIT
      ? [{ name: "webkit-iphone", use: { ...devices["iPhone 13"] } }]
      : []),
  ],
  webServer: EXTERNAL
    ? undefined
    : {
        command: `./node_modules/.bin/next dev --port ${PORT}`,
        url: URL,
        reuseExistingServer: true,
        timeout: 180_000,
        env: { APP_URL: URL, BETTER_AUTH_URL: URL },
      },
});
