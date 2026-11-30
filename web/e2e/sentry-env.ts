/**
 * Sentry settings shared by playwright.config.ts (build env) and the specs.
 *
 * Default: a FAKE SaaS-shaped DSN, so the browser SDK is enabled and posts to
 * the same-origin tunnel `/monitoring` (`?o=1&p=1` before @sentry/nextjs
 * 11.19; from 11.19 the DSN travels in the envelope header). The shared fixtures stub that
 * route: nothing ever reaches sentry.io. The server SDK is disabled in E2E
 * (`SENTRY_DISABLE_SERVER=1`), so the Node server never calls Sentry either.
 *
 * `E2E_SENTRY_DSN=off npm run test:e2e` builds WITHOUT a DSN and runs the
 * "no DSN, no requests" checks instead. ("off" rather than an empty value:
 * Windows drops empty environment variables.)
 */
const raw = process.env.E2E_SENTRY_DSN;

export const E2E_SENTRY_DSN: string =
  raw === "off" ? "" : raw?.trim() || "https://e2e0public0key@o1.ingest.sentry.io/1";

/** Tunnel path configured with `tunnelRoute` in next.config.ts. */
export const SENTRY_TUNNEL_PATH = "/monitoring";

export function isSentryTunnelUrl(url: URL): boolean {
  return url.pathname === SENTRY_TUNNEL_PATH || url.pathname === `${SENTRY_TUNNEL_PATH}/`;
}
