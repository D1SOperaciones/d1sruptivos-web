/**
 * HTTP security headers for every route, applied from `next.config.ts`
 * (`async headers()`). Rationale, origins and trade-offs:
 * docs/seguridad-headers.md.
 *
 * CSP strategy: STATIC policy without nonces, so pages stay prerendered
 * (○ / ●) and cacheable at the CDN. `script-src` needs 'unsafe-inline'
 * because App Router static HTML contains inline scripts (RSC flight data
 * `self.__next_f.push(...)` and the Consent Mode defaults) that a static
 * header cannot hash or nonce. Every other directive is strict.
 *
 * Evaluated when Next.js loads the config (build / `next start`), so the env
 * switches below apply per build. Only relative imports of import-free
 * modules: it is loaded by next.config.ts, outside the app's path aliases.
 */

import { resolveAppEnv } from "./env";

export interface HeaderEntry {
  key: string;
  value: string;
}

/** Third-party origins, grouped by vendor (see docs/seguridad-headers.md). */
const GOOGLE_ANALYTICS = {
  // gtag.js loader (GA4). Loaded only with analytics consent.
  script: ["https://www.googletagmanager.com"],
  // GA4 collection endpoints (region1.*, www.*), GA4 alternative domain and
  // the Google Signals / Consent Mode pings.
  connect: [
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://*.googletagmanager.com",
    "https://*.g.doubleclick.net",
    "https://www.google.com",
  ],
  img: [
    "https://*.google-analytics.com",
    "https://*.googletagmanager.com",
    "https://*.g.doubleclick.net",
    "https://www.google.com",
  ],
} as const;

const META_PIXEL = {
  // fbevents.js and the per-pixel config script (signals/config/<id>).
  script: ["https://connect.facebook.net"],
  // Events go to www.facebook.com/tr as fetch/beacon or image.
  connect: ["https://www.facebook.com", "https://connect.facebook.net"],
  img: ["https://www.facebook.com"],
} as const;

const CLOUDFLARE_TURNSTILE = {
  // api.js loader (only on /cotizar) and the challenge iframe.
  script: ["https://challenges.cloudflare.com"],
  frame: ["https://challenges.cloudflare.com"],
} as const;

/**
 * Vercel Toolbar / comments, injected only into Vercel Preview deployments
 * (plan B hosting: never added on Hostinger, where VERCEL_ENV is unset).
 * Origins from https://vercel.com/docs/vercel-toolbar/managing-toolbar#using-a-content-security-policy
 */
const VERCEL_PREVIEW = {
  script: ["https://vercel.live"],
  connect: ["https://vercel.live", "wss://ws-us3.pusher.com"],
  img: ["https://vercel.live", "https://vercel.com"],
  frame: ["https://vercel.live"],
  font: ["https://vercel.live", "https://assets.vercel.com"],
  style: ["https://vercel.live"],
} as const;

interface CspOptions {
  /** `next dev`: React needs 'unsafe-eval' for its debugging features. */
  isDev: boolean;
  /** Vercel Preview: allow the Vercel Toolbar. */
  isVercelPreview: boolean;
  /**
   * Served over HTTPS (any deployed environment: production / staging on
   * Hostinger, or a Vercel deployment). Adds
   * `upgrade-insecure-requests`, which would break plain-http localhost.
   */
  isHttps: boolean;
}

function directive(name: string, sources: readonly string[]): string {
  return sources.length > 0 ? `${name} ${sources.join(" ")}` : name;
}

export function buildContentSecurityPolicy({ isDev, isVercelPreview, isHttps }: CspOptions): string {
  const preview = (list: readonly string[]) => (isVercelPreview ? list : []);

  const directives = [
    directive("default-src", ["'self'"]),
    directive("script-src", [
      "'self'",
      // Required by static App Router HTML (see module comment).
      "'unsafe-inline'",
      ...(isDev ? ["'unsafe-eval'"] : []),
      ...GOOGLE_ANALYTICS.script,
      ...META_PIXEL.script,
      ...CLOUDFLARE_TURNSTILE.script,
      ...preview(VERCEL_PREVIEW.script),
    ]),
    // React `style={...}` props and next/font / Tailwind inline styles.
    directive("style-src", ["'self'", "'unsafe-inline'", ...preview(VERCEL_PREVIEW.style)]),
    directive("img-src", [
      "'self'",
      "data:",
      "blob:",
      ...GOOGLE_ANALYTICS.img,
      ...META_PIXEL.img,
      ...preview(VERCEL_PREVIEW.img),
    ]),
    directive("font-src", ["'self'", ...preview(VERCEL_PREVIEW.font)]),
    // 'self' also covers the Sentry tunnel (/monitoring) and, in dev, HMR.
    directive("connect-src", [
      "'self'",
      ...GOOGLE_ANALYTICS.connect,
      ...META_PIXEL.connect,
      ...preview(VERCEL_PREVIEW.connect),
    ]),
    directive("frame-src", [...CLOUDFLARE_TURNSTILE.frame, ...preview(VERCEL_PREVIEW.frame)]),
    directive("worker-src", ["'self'", "blob:"]),
    directive("manifest-src", ["'self'"]),
    directive("media-src", ["'self'"]),
    directive("object-src", ["'none'"]),
    directive("base-uri", ["'self'"]),
    directive("form-action", ["'self'"]),
    directive("frame-ancestors", ["'none'"]),
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

/**
 * Minimal Permissions-Policy: powerful features this site never uses are
 * disabled for the page and every embedded frame. Only features Chrome
 * recognizes (unknown names log console errors).
 */
export const PERMISSIONS_POLICY = [
  "accelerometer=()",
  "browsing-topics=()",
  "camera=()",
  "display-capture=()",
  "geolocation=()",
  "gyroscope=()",
  "hid=()",
  "magnetometer=()",
  "microphone=()",
  "midi=()",
  "payment=()",
  "serial=()",
  "usb=()",
].join(", ");

/** No `preload` until the production domain is confirmed (docs). */
export const HSTS_VALUE = "max-age=63072000; includeSubDomains";

export interface SecurityHeadersEnv {
  NODE_ENV?: string;
  /** production | staging | development (src/lib/env.ts). */
  APP_ENV?: string;
  NEXT_PUBLIC_APP_ENV?: string;
  /** Vercel system variables (plan B hosting). */
  VERCEL?: string;
  VERCEL_ENV?: string;
  /** "true" -> send the CSP as Content-Security-Policy-Report-Only. */
  CSP_REPORT_ONLY?: string;
}

export function securityHeaders(env: SecurityHeadersEnv = process.env): HeaderEntry[] {
  const csp = buildContentSecurityPolicy({
    isDev: env.NODE_ENV === "development",
    isVercelPreview: env.VERCEL_ENV === "preview",
    isHttps: resolveAppEnv(env) !== "development" || env.VERCEL === "1",
  });
  const reportOnly = env.CSP_REPORT_ONLY === "true";

  return [
    {
      key: reportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy",
      value: csp,
    },
    // Ignored by browsers over plain http (localhost), effective on HTTPS.
    { key: "Strict-Transport-Security", value: HSTS_VALUE },
    // Legacy twin of frame-ancestors 'none' (old browsers, scanners).
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    // Isolates the browsing context group. External links (wa.me, social)
    // already open with rel="noopener"; no flow relies on window.opener.
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}
