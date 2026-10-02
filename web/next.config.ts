import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { legacyRedirectRules } from "./src/lib/legacy-redirects";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Do not advertise the framework (X-Powered-By: Next.js).
  poweredByHeader: false,
  // Security headers on every route. Policy lives in src/lib/security-headers.ts.
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders() }];
  },
  // 301 from the previous sites' URLs (docs/redirecciones-301.md).
  async redirects() {
    return legacyRedirectRules();
  },
  images: {
    // AVIF first (smallest), WebP as fallback; the optimizer picks the first
    // format the browser accepts. Originals in public/clients are already
    // capped at 2400 px by scripts/optimize-images.mjs.
    formats: ["image/avif", "image/webp"],
  },
};

// -----------------------------------------------------------------------------
// Sentry (error monitoring). Guide: docs/monitoreo.md
// -----------------------------------------------------------------------------
// Source maps are generated and uploaded ONLY when the build runs in CI
// (Vercel sets CI=1) with SENTRY_AUTH_TOKEN + SENTRY_ORG + SENTRY_PROJECT.
// Otherwise they are disabled entirely, so no `.map` file is ever public.
// The token is read from the environment at build time and never reaches
// the bundle.
const uploadSourceMaps = Boolean(
  process.env.CI &&
    process.env.SENTRY_AUTH_TOKEN &&
    process.env.SENTRY_ORG &&
    process.env.SENTRY_PROJECT,
);

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  // Outside CI the token is not passed at all: local builds never call Sentry.
  authToken: uploadSourceMaps ? process.env.SENTRY_AUTH_TOKEN : undefined,
  release: { create: uploadSourceMaps },
  // Same-origin tunnel (keep in sync with SENTRY_TUNNEL_ROUTE in
  // src/lib/monitoring/sentry.ts): avoids ad blockers and keeps the CSP
  // `connect-src 'self'`.
  tunnelRoute: "/monitoring",
  sourcemaps: { disable: !uploadSourceMaps, deleteSourcemapsAfterUpload: true },
  widenClientFileUpload: uploadSourceMaps,
  silent: !uploadSourceMaps,
  // Do not send the plugin's own usage telemetry to Sentry.
  telemetry: false,
});
