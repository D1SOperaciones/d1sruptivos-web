import { test as base, expect, type Page, type Request } from "@playwright/test";
import {
  CONSENT_COOKIE_NAME,
  serializeConsentValue,
  type ConsentChoice,
} from "../src/lib/consent/consent";
import { isSentryTunnelUrl } from "./sentry-env";

/**
 * Shared Playwright fixtures.
 *
 * `consent` pre-seeds the first-party consent cookie so the cookie banner
 * does not cover the UI under test. Default: "necessary" (analytics and
 * marketing denied, so no third-party tag loads in ordinary tests).
 * Use `test.use({ consent: null })` to start as a first-time visitor.
 */
export type ConsentPreset = "necessary" | "analytics" | "marketing" | "all" | null;

const PRESETS: Record<Exclude<ConsentPreset, null>, ConsentChoice> = {
  necessary: { analytics: false, marketing: false },
  analytics: { analytics: true, marketing: false },
  marketing: { analytics: false, marketing: true },
  all: { analytics: true, marketing: true },
};

export const test = base.extend<{ consent: ConsentPreset }>({
  consent: ["necessary", { option: true }],
  context: async ({ context, consent, baseURL }, provide) => {
    // The E2E build has a fake Sentry DSN: answer the same-origin tunnel
    // locally so no envelope is ever proxied to sentry.io. Specs that inspect
    // envelopes add their own `page.route` (it takes precedence).
    await context.route(isSentryTunnelUrl, (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
    );
    if (consent && baseURL) {
      await context.addCookies([
        {
          name: CONSENT_COOKIE_NAME,
          value: serializeConsentValue(PRESETS[consent], Date.now() / 1000),
          url: baseURL,
          sameSite: "Lax",
        },
      ]);
    }
    await provide(context);
  },
});

export { expect };

/** Hosts that must never be contacted without consent. */
export const TRACKING_URL_PATTERNS: readonly RegExp[] = [
  /^https?:\/\/([^/]+\.)?googletagmanager\.com\//,
  /^https?:\/\/([^/]+\.)?google-analytics\.com\//,
  /^https?:\/\/([^/]+\.)?analytics\.google\.com\//,
  /^https?:\/\/connect\.facebook\.net\//,
  /^https?:\/\/([^/]+\.)?facebook\.com\/tr/,
];

export function isTrackingRequest(url: string): boolean {
  return TRACKING_URL_PATTERNS.some((pattern) => pattern.test(url));
}

/** Records every request to a tracking host made by the page. */
export function recordTrackingRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (request: Request) => {
    if (isTrackingRequest(request.url())) seen.push(request.url());
  });
  return seen;
}

/**
 * Replaces gtag.js / fbevents.js with empty local stubs so tests never hit
 * the real vendors. The request is still emitted (and recorded), and the
 * queued `dataLayer` / `fbq.queue` calls stay inspectable.
 */
export async function stubTrackingScripts(page: Page): Promise<void> {
  await page.route(
    (url) => isTrackingRequest(url.href),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: "/* e2e stub */",
      }),
  );
}

/** `dataLayer` entries as plain arrays (gtag pushes `arguments` objects). */
export async function readDataLayer(page: Page): Promise<unknown[][]> {
  return page.evaluate(() =>
    (window.dataLayer ?? []).map((entry) =>
      Array.from(entry as ArrayLike<unknown>, (v) => (v instanceof Date ? "Date" : v)),
    ),
  );
}
