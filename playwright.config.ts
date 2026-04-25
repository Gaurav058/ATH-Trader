import { defineConfig, devices } from "@playwright/test";

/**
 * AeroNex v1.0.0-gtm — multi-realm smoke + auth-surface suite.
 *
 * Covers the three browser-facing realms by hitting the same locator set
 * against each portal's base URL. We do NOT seed the DB here; instead we
 * verify route reachability, CSRF token wiring, security headers, login
 * form structure and reject-on-empty behaviour.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  retries: 1,
  workers: 4,
  reporter: [
    ["list"],
    ["html", { outputFolder: "FINAL_GTM_HARDENING_REPORT_2026-04-25/playwright-report", open: "never" }],
    ["json", { outputFile: "FINAL_GTM_HARDENING_REPORT_2026-04-25/playwright-results.json" }],
  ],
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "broker",
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:4100" },
      testIgnore: /api\.spec\.ts$/,
    },
    {
      name: "client",
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:4101" },
      testIgnore: /api\.spec\.ts$/,
    },
    {
      name: "infraos",
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:4102" },
      testIgnore: /api\.spec\.ts$/,
    },
    {
      name: "api",
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:4103" },
      testMatch: /api\.spec\.ts$/,
    },
  ],
});
