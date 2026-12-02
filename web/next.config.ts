import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { checkBuildEnv, formatEnvBanner } from "./src/lib/deploy-env";
import { getExplicitAppEnv, isStaging } from "./src/lib/env";
import { siteRedirectRules } from "./src/lib/host-redirects";
import { moveSentryLoadersToEnv } from "./src/lib/monitoring/sentry-build";
import { securityHeaders } from "./src/lib/security-headers";

// -----------------------------------------------------------------------------
// Deployment environment guard (src/lib/deploy-env.ts, docs/deploy-hostinger.md)
// -----------------------------------------------------------------------------
// Only during `next build` (this file is also loaded by `next dev` / `next
// start`). .env* files are already loaded at this point. Errors stop the
// build, so a misconfigured deploy never replaces the version online.
const isBuild = process.argv.includes("build");
if (isBuild) {
  const { errors, warnings } = checkBuildEnv(process.env);
  if (warnings.length > 0) console.warn(formatEnvBanner("env:warning", warnings));
  if (errors.length > 0) {
    throw new Error(`\n${formatEnvBanner("env", errors)}\nBuild stopped (see docs/deploy-hostinger.md).`);
  }
}

// NEXT_PUBLIC_APP_ENV is derived from APP_ENV so the browser bundle (Sentry
// environment) and the server agree, and a server started without APP_ENV
// still knows what it was built for. Only set when declared: an undeclared
// build keeps resolving to "development".
const declaredAppEnv = getExplicitAppEnv();

const nextConfig: NextConfig = {
  // Self-contained server in .next/standalone (Hostinger also forces this
  // value before building). scripts/prepare-standalone.mjs (postbuild)
  // copies public/ and .next/static next to server.js.
  output: "standalone",
  // The file tracer copies sharp's .node binding but not the libvips shared
  // library next to it, so image optimization silently served the original
  // files from .next/standalone. Ship sharp and its platform packages whole
  // (only the platform installed by `npm ci` exists in node_modules/@img).
  outputFileTracingIncludes: {
    "/*": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*"],
  },
  // Do not advertise the framework (X-Powered-By: Next.js).
  poweredByHeader: false,
  experimental: {
    // Turbopack runs webpack loaders (Sentry's valueInjectionLoader on
    // instrumentation*.ts) and PostCSS (Tailwind) in Node.js. By default it
    // spawns a pool of child processes and talks to them over local sockets;
    // Hostinger's shared hosting kills them ("node process exited before we
    // could connect to it"), so the build failed. Worker threads run the same
    // work inside the build process. In this mode Turbopack can mix up jobs
    // between worker kinds, so Sentry's loaders are removed below
    // (moveSentryLoadersToEnv) and only the PostCSS worker remains.
    // See docs/deploy-hostinger.md.
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
  ...(declaredAppEnv ? { env: { NEXT_PUBLIC_APP_ENV: declaredAppEnv } } : {}),
  async headers() {
    return [
      // Security headers on every route. Policy lives in src/lib/security-headers.ts.
      { source: "/:path*", headers: securityHeaders() },
      // Staging must never be indexed, even if a link to it leaks
      // (robots.txt already disallows crawling there).
      ...(isStaging()
        ? [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }]
        : []),
    ];
  },
  // apex -> www (301, host-based) and the 301s from the previous sites
  // (docs/redirecciones-301.md), combined to avoid chains: src/lib/host-redirects.ts.
  async redirects() {
    return siteRedirectRules();
  },
  images: {
    // AVIF first (smallest), WebP as fallback; the optimizer picks the first
    // format the browser accepts. Originals in public/clients are already
    // capped at 2400 px by scripts/optimize-images.mjs. Encoding uses `sharp`
    // (explicit dependency: required by self-hosted image optimization).
    formats: ["image/avif", "image/webp"],
    // Next 16 only serves allow-listed qualities; 90 keeps small UI text sharp in the portfolio web mockups.
    qualities: [75, 90],
  },
};

// -----------------------------------------------------------------------------
// Sentry (error monitoring). Guide: docs/monitoreo.md
// -----------------------------------------------------------------------------
// Source maps are generated and uploaded ONLY when the build runs with CI set
// and SENTRY_AUTH_TOKEN + SENTRY_ORG + SENTRY_PROJECT (on Hostinger: add
// CI=1 and the three variables in hPanel, see docs/deploy-hostinger.md).
// Otherwise they are disabled entirely, so no `.map` file is ever public.
// The token is read from the environment at build time and never reaches
// the bundle.
const uploadSourceMaps = Boolean(
  process.env.CI &&
    process.env.SENTRY_AUTH_TOKEN &&
    process.env.SENTRY_ORG &&
    process.env.SENTRY_PROJECT,
);

export default moveSentryLoadersToEnv(withSentryConfig(nextConfig, {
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
}));
