/**
 * Single source of truth for the public site URL.
 *
 * Resolution order:
 *  1. `NEXT_PUBLIC_SITE_URL` (REQUIRED on deployed environments: set it in
 *     hPanel for production and staging; see docs/deploy-hostinger.md).
 *  2. Fallback by environment (`getAppEnv()`, src/lib/env.ts), logging an
 *     error on deployed environments because the variable is missing:
 *       production  -> https://www.d1sruptivos.com
 *       staging     -> https://staging.d1sruptivos.com
 *                      (Vercel Preview, plan B: https://$VERCEL_URL)
 *       development -> http://localhost:3000
 *
 * Notes:
 *  - The build fails before getting here when a deployed environment lacks
 *    a valid `NEXT_PUBLIC_SITE_URL` (src/lib/deploy-env.ts); the fallbacks
 *    keep a misconfigured RUNTIME pointing to the right host anyway.
 *  - In client components only `NEXT_PUBLIC_*` values are inlined, so
 *    prefer importing this module from Server Components, metadata, route
 *    handlers, etc.
 *  - The value never has a trailing slash.
 */
import { PRODUCTION_SITE_URL, STAGING_SITE_URL, LOCAL_SITE_URL } from "./domains";
import { getAppEnv } from "./env";

export { PRODUCTION_SITE_URL };

export function normalizeSiteUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin + url.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function log(level: "warn" | "error", message: string): void {
  // Only on the server (build / SSR logs), never in the browser console.
  if (typeof window === "undefined") {
    console[level](`[site] ${message}`);
  }
}

function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    const normalized = normalizeSiteUrl(explicit);
    if (normalized) return normalized;
    log(
      "warn",
      `NEXT_PUBLIC_SITE_URL="${explicit}" is not a valid http(s) URL; ignoring it and using the fallback.`,
    );
  }

  const appEnv = getAppEnv();

  if (appEnv === "production") {
    log(
      "error",
      `NEXT_PUBLIC_SITE_URL is missing in production; falling back to ${PRODUCTION_SITE_URL}. Set it in hPanel -> Environment variables.`,
    );
    return PRODUCTION_SITE_URL;
  }

  if (appEnv === "staging") {
    // Vercel Preview (plan B, no APP_ENV): each preview has its own URL.
    const vercelUrl = process.env.VERCEL_URL?.trim();
    if (!process.env.APP_ENV && process.env.VERCEL_ENV === "preview" && vercelUrl) {
      return `https://${vercelUrl}`;
    }
    log(
      "error",
      `NEXT_PUBLIC_SITE_URL is missing in staging; falling back to ${STAGING_SITE_URL}. Set it in hPanel -> Environment variables.`,
    );
    return STAGING_SITE_URL;
  }

  // Undeclared environment: next.config.ts (build) and instrumentation.ts
  // (server start) already print one loud banner; no per-worker spam here.
  return LOCAL_SITE_URL;
}

/** Public origin of the current deployment, without trailing slash. */
export const SITE_URL: string = resolveSiteUrl();
