/**
 * Single source of truth for the public site URL.
 *
 * Resolution order:
 *  1. `NEXT_PUBLIC_SITE_URL` (set in Vercel -> Production).
 *  2. Vercel Production (`VERCEL_ENV=production`) -> canonical production URL.
 *  3. Vercel Preview (`VERCEL_ENV=preview`) -> `https://${VERCEL_URL}`.
 *  4. Local / anything else -> `http://localhost:3000`.
 *
 * Notes:
 *  - `VERCEL_ENV` and `VERCEL_URL` are server-only system variables. In client
 *    components only `NEXT_PUBLIC_SITE_URL` is inlined, so prefer importing
 *    this module from Server Components, metadata, route handlers, etc.
 *  - The value never has a trailing slash.
 */

/** Canonical production origin (www is primary; apex redirects to it in Vercel). */
export const PRODUCTION_SITE_URL = "https://www.d1sruptivos.com";

const LOCAL_SITE_URL = "http://localhost:3000";

function normalizeUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin + url.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function warn(message: string): void {
  // Only on the server (build / SSR logs), never in the browser console.
  if (typeof window === "undefined") {
    console.warn(`[site] ${message}`);
  }
}

function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    const normalized = normalizeUrl(explicit);
    if (normalized) return normalized;
    warn(
      `NEXT_PUBLIC_SITE_URL="${explicit}" is not a valid http(s) URL; ignoring it and using the fallback.`,
    );
  }

  const vercelEnv = process.env.VERCEL_ENV;

  if (vercelEnv === "production") {
    warn(
      `NEXT_PUBLIC_SITE_URL is not set in Vercel Production; falling back to ${PRODUCTION_SITE_URL}. Set it in Project -> Settings -> Environment Variables.`,
    );
    return PRODUCTION_SITE_URL;
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelEnv === "preview" && vercelUrl) {
    return `https://${vercelUrl}`;
  }

  if (process.env.NODE_ENV === "production" && !vercelEnv) {
    warn(
      `NEXT_PUBLIC_SITE_URL is not set; using ${LOCAL_SITE_URL} for metadataBase and absolute URLs. Set it before deploying outside Vercel.`,
    );
  }

  return LOCAL_SITE_URL;
}

/** Public origin of the current deployment, without trailing slash. */
export const SITE_URL: string = resolveSiteUrl();
