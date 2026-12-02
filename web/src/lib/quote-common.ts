/**
 * Zod-free part of the /cotizar contract, shared by the browser and the server.
 *
 * Split out of quote-schema.ts for performance: that file builds Zod schemas
 * at import time (~90 KB gzip in the browser). Code that runs on EVERY page
 * (the first-touch AttributionTracker in the root layout) and the parts of
 * QuoteForm needed to render import from here, so Zod is only downloaded
 * when the form is actually validated. quote-schema.ts re-exports all of
 * this: server code keeps importing from there.
 *
 * Never import server-only modules here: this file ships to the browser.
 */

/**
 * Name of the honeypot field. Deliberately non-semantic: names such as
 * "website", "url" or "company" get autofilled by browsers and password
 * managers, which would reject real prospects as bots.
 */
export const QUOTE_HONEYPOT_FIELD = "qf_extra";

/** Turnstile widget `action`, checked again by the server. */
export const QUOTE_TURNSTILE_ACTION = "quote";

// Control chars: C0 range, DEL, C1 range, plus Unicode line/paragraph separators.
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;

export function normalizeSingleLine(value: string): string {
  return value.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim();
}

/* -------------------------------------------------------------------------- */
/* First-touch attribution                                                    */
/* -------------------------------------------------------------------------- */

/** Max lengths for the optional first-touch attribution (characters). */
export const ATTRIBUTION_LIMITS = {
  utm: 150,
  clickId: 255,
  landingPage: 300,
  referrer: 300,
} as const;

/** Single-line text, clamped. Anything else (or empty) becomes `undefined`. */
function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string" || value.length > 4 * max) return undefined;
  const clean = normalizeSingleLine(value);
  return clean ? clean.slice(0, max) : undefined;
}

const cleanUtm = (value: unknown) => cleanText(value, ATTRIBUTION_LIMITS.utm);

/** gclid / fbclid: URL-safe token characters only. */
function cleanClickId(value: unknown): string | undefined {
  const clean = cleanText(value, ATTRIBUTION_LIMITS.clickId);
  return clean && /^[\w.-]+$/.test(clean) ? clean : undefined;
}

/** Same-site path only (no query, no fragment, no scheme / host). */
function cleanLandingPage(value: unknown): string | undefined {
  const clean = cleanText(value, ATTRIBUTION_LIMITS.landingPage);
  return clean && /^\/(?!\/)[^\s?#\\]*$/.test(clean) ? clean : undefined;
}

/**
 * External referrer reduced to `origin + pathname`: query strings and
 * fragments can carry personal data (search terms, emails, tokens).
 */
export function cleanReferrer(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return undefined;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    if (url.username || url.password) return undefined;
    const reduced = `${url.origin}${url.pathname === "/" ? "" : url.pathname}`;
    return reduced.length <= ATTRIBUTION_LIMITS.referrer ? reduced : undefined;
  } catch {
    return undefined;
  }
}

/** One cleaner per allowed key (the key set is closed: see parseAttribution). */
const ATTRIBUTION_CLEANERS = {
  utmSource: cleanUtm,
  utmMedium: cleanUtm,
  utmCampaign: cleanUtm,
  utmTerm: cleanUtm,
  utmContent: cleanUtm,
  gclid: cleanClickId,
  fbclid: cleanClickId,
  landingPage: cleanLandingPage,
  referrer: cleanReferrer,
} satisfies Record<string, (value: unknown) => string | undefined>;

export type QuoteAttribution = Partial<Record<keyof typeof ATTRIBUTION_CLEANERS, string>>;
export const QUOTE_ATTRIBUTION_KEYS = Object.keys(ATTRIBUTION_CLEANERS) as (keyof QuoteAttribution)[];

function isAttributionKey(key: string): key is keyof QuoteAttribution {
  return Object.prototype.hasOwnProperty.call(ATTRIBUTION_CLEANERS, key);
}

/**
 * Parses untrusted first-touch attribution (sessionStorage in the browser,
 * request body on the server). Every field is optional and LENIENT: a
 * malformed value is dropped instead of rejecting the lead. Anything that
 * is not a plain object, or has an unknown key, drops the whole object (the
 * lead itself still goes through). Returns only the fields that survived,
 * or `undefined`.
 */
export function parseAttribution(value: unknown): QuoteAttribution | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const out: QuoteAttribution = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!isAttributionKey(key)) return undefined;
    if (raw === undefined) continue;
    const clean = ATTRIBUTION_CLEANERS[key](raw);
    if (clean) out[key] = clean;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
