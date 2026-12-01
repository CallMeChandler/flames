import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against the local dev server + local embedded Postgres (run `pnpm db:start` and
 * `pnpm db:seed` first). Uses synthetic demo data and the mock/dev adapters only.
 */
const PORT = 3100;
const URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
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
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testMatch: /smoke\.spec\.ts/ },
  ],
  webServer: {
    command: `./node_modules/.bin/next dev --port ${PORT}`,
    url: URL,
    reuseExistingServer: true,
    timeout: 180_000,
    env: { APP_URL: URL, BETTER_AUTH_URL: URL },
  },
});
