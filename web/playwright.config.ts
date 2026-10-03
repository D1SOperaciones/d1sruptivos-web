import { defineConfig, devices } from "@playwright/test";
import { E2E_SENTRY_DSN } from "./e2e/sentry-env";

// Override with E2E_PORT when several checkouts run E2E at the same time.
const PORT = Number(process.env.E2E_PORT ?? 3200);
const baseURL = `http://localhost:${PORT}`;

/**
 * E2E config. Uses the system Google Chrome (`channel: "chrome"`) so no
 * Playwright browser download is required. Do not run `playwright install`.
 */
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL,
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chrome",
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "tablet",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chrome",
        viewport: { width: 768, height: 1024 },
        hasTouch: true,
      },
    },
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chrome",
        viewport: { width: 1280, height: 800 },
      },
    },
    // Launch gate only (e2e/launch-gate.spec.ts): extra browsers / devices.
    // Edge is the system install (`channel: "msedge"`). The phone projects
    // are Chrome emulation (viewport + UA + touch): NOT real Safari/WebKit.
    {
      name: "edge-desktop",
      testMatch: /launch-gate\.spec\.ts/,
      use: {
        ...devices["Desktop Edge"],
        channel: "msedge",
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: "android-emulated",
      testMatch: /launch-gate\.spec\.ts/,
      use: { ...devices["Pixel 7"], channel: "chrome" },
    },
    {
      name: "iphone-emulated",
      testMatch: /launch-gate\.spec\.ts/,
      use: { ...devices["iPhone 13"], browserName: "chromium", channel: "chrome" },
    },
  ],
  webServer: {
    // Same artifact as production: the standalone server (output:
    // "standalone" + postbuild copy of public/ and .next/static). It reads
    // the port from PORT (set below), not from `-p`.
    command: "npm run build && npm run start:standalone",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    stdout: "pipe",
    stderr: "pipe",
    // Fake tracking IDs so consent tests can assert that tags DO load after
    // opting in. Tests stub the vendor scripts with page.route: nothing ever
    // reaches Google or Meta. These override any value in .env.local.
    env: {
      PORT: String(PORT),
      // Bind every interface so `localhost` works whether it resolves to
      // 127.0.0.1 or ::1 (and ignore a HOSTNAME exported by the shell).
      HOSTNAME: "0.0.0.0",
      // Declared local environment: robots.txt disallows, providers are
      // simulated, and the build / runtime env guards stay quiet
      // (src/lib/deploy-env.ts). Only for the server process: the unit-style
      // specs set their own variables.
      APP_ENV: "development",
      NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-E2ETEST000",
      NEXT_PUBLIC_META_PIXEL_ID: "100000000000001",
      // Fake Sentry DSN (browser only; see e2e/sentry-env.ts). The fixtures
      // stub the /monitoring tunnel and the server SDK stays off.
      NEXT_PUBLIC_SENTRY_DSN: E2E_SENTRY_DSN,
      SENTRY_DISABLE_SERVER: "1",
    },
  },
});
