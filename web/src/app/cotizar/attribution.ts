/**
 * First-touch attribution for /cotizar. CLIENT ONLY (uses window).
 *
 * Saves, once per browser tab session, where the visitor came from: UTM
 * parameters, gclid / fbclid, the landing page PATH and the external
 * referrer reduced to origin + path. Stored in `sessionStorage` (no cookies,
 * cleared when the tab closes) and only sent to our server when the visitor
 * submits the quote form.
 *
 * Privacy: query strings other than the UTM / click-id parameters are never
 * read; the referrer loses its query and fragment; a same-site referrer is
 * dropped. The values go through the shared lenient parser before being
 * stored and again on the server (`parseAttribution` in quote-common.ts: no
 * Zod, so the global AttributionTracker does not ship Zod to every page).
 */
import { parseAttribution, type QuoteAttribution } from "@/lib/quote-common";

export const FIRST_TOUCH_STORAGE_KEY = "d1s_first_touch";

const PARAMS: Record<string, keyof QuoteAttribution> = {
  utm_source: "utmSource",
  utm_medium: "utmMedium",
  utm_campaign: "utmCampaign",
  utm_term: "utmTerm",
  utm_content: "utmContent",
  gclid: "gclid",
  fbclid: "fbclid",
};

function externalReferrer(): string | undefined {
  if (!document.referrer) return undefined;
  try {
    const ref = new URL(document.referrer);
    return ref.origin === window.location.origin ? undefined : document.referrer;
  } catch {
    return undefined;
  }
}

/** Reads the current URL + referrer. Pure apart from `window` / `document`. */
export function readCurrentTouch(): QuoteAttribution | undefined {
  const url = new URL(window.location.href);
  const raw: Record<string, string | undefined> = {
    landingPage: url.pathname,
    referrer: externalReferrer(),
  };
  for (const [param, field] of Object.entries(PARAMS)) {
    const value = url.searchParams.get(param);
    if (value) raw[field] = value;
  }
  return parseAttribution(raw);
}

/** Stores the first touch of this tab session (first call wins). */
export function captureFirstTouch(): void {
  try {
    if (window.sessionStorage.getItem(FIRST_TOUCH_STORAGE_KEY)) return;
    const touch = readCurrentTouch();
    if (touch) window.sessionStorage.setItem(FIRST_TOUCH_STORAGE_KEY, JSON.stringify(touch));
  } catch {
    // Storage disabled (privacy mode, quota): attribution is optional.
  }
}

/** First touch of the session, or the current page if nothing was stored. */
export function readAttribution(): QuoteAttribution | undefined {
  try {
    const stored = window.sessionStorage.getItem(FIRST_TOUCH_STORAGE_KEY);
    if (stored) return parseAttribution(JSON.parse(stored));
  } catch {
    // Corrupt or unavailable storage: fall through.
  }
  try {
    return readCurrentTouch();
  } catch {
    return undefined;
  }
}
