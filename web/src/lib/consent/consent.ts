/**
 * Cookie consent: shared contract (isomorphic, no browser APIs at import).
 *
 * Imported by the browser (banner, analytics loaders) AND by server code
 * (e.g. the Meta Conversions API in POST /api/quote must check marketing
 * consent before sending anything). Keep it free of `window` / `document`
 * access at module level and of server-only imports.
 *
 * Cookie contract (first-party, readable by JS and by the server):
 *   name     d1s_consent
 *   value    v1:a<0|1>:m<0|1>:<unix seconds of the decision>
 *            e.g. "v1:a1:m0:1759190400" = analytics granted, marketing denied
 *   attrs    Path=/; Max-Age=15552000 (180 days); SameSite=Lax; Secure on https
 *
 * Any other value (missing, malformed, another version) means "no decision":
 * everything stays denied and the banner is shown again. Bump
 * CONSENT_VERSION when categories or vendors change materially so every
 * visitor is asked again.
 */

export const CONSENT_COOKIE_NAME = "d1s_consent";
export const CONSENT_VERSION = 1;
/** 180 days (6 months). Re-ask after that. */
export const CONSENT_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

export interface ConsentChoice {
  /** GA4 (analytics_storage). */
  analytics: boolean;
  /** Meta Pixel / ads (ad_storage, ad_user_data, ad_personalization). */
  marketing: boolean;
}

export interface StoredConsent extends ConsentChoice {
  /** Unix seconds when the visitor made the decision. */
  decidedAt: number;
}

/**
 * Marks the cookie banner while it is server-rendered / hydrating (consent
 * still unknown). The <head> script hides it for returning visitors.
 */
export const CONSENT_PREHYDRATION_ATTR = "data-consent-prehydration";

export const DENIED_CONSENT: ConsentChoice = { analytics: false, marketing: false };
export const ALL_GRANTED_CONSENT: ConsentChoice = { analytics: true, marketing: true };

const COOKIE_VALUE_PATTERN = /^v(\d+):a([01]):m([01]):(\d{1,12})$/;

/** Parses the raw cookie value. Returns null when there is no valid decision. */
export function parseConsentValue(value: string | null | undefined): StoredConsent | null {
  if (!value) return null;
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  const match = COOKIE_VALUE_PATTERN.exec(decoded.trim());
  if (!match) return null;
  if (Number(match[1]) !== CONSENT_VERSION) return null;
  return {
    analytics: match[2] === "1",
    marketing: match[3] === "1",
    decidedAt: Number(match[4]),
  };
}

export function serializeConsentValue(choice: ConsentChoice, decidedAt: number): string {
  return `v${CONSENT_VERSION}:a${choice.analytics ? 1 : 0}:m${choice.marketing ? 1 : 0}:${Math.floor(decidedAt)}`;
}

/**
 * Server helper: true only when the request carries a valid, current-version
 * consent cookie with marketing granted. Use it before sending any Meta CAPI
 * event (see docs/meta-pixel-capi.md).
 *
 * @example
 *   hasMarketingConsent(request.cookies.get(CONSENT_COOKIE_NAME)?.value)
 */
export function hasMarketingConsent(cookieValue: string | null | undefined): boolean {
  return parseConsentValue(cookieValue)?.marketing === true;
}

/** Google Consent Mode v2 signals for a choice. */
export function toGoogleConsent(choice: ConsentChoice) {
  const ads = choice.marketing ? "granted" : "denied";
  return {
    ad_storage: ads,
    ad_user_data: ads,
    ad_personalization: ads,
    analytics_storage: choice.analytics ? "granted" : "denied",
  } as const;
}

/**
 * Inline script rendered in <head> BEFORE any tag can load:
 *  1. defines `dataLayer` and the `gtag` queue function (no network);
 *  2. sets Consent Mode v2 defaults to denied;
 *  3. if a valid stored decision exists, immediately issues `consent update`
 *     so returning visitors are not counted as denied.
 * It never loads gtag.js / fbevents.js: the consent-gated loaders do that.
 *  4. with a valid stored decision, also injects a one-line <style> that
 *     hides the server-rendered cookie banner (marked with
 *     CONSENT_PREHYDRATION_ATTR) so returning visitors never see it flash
 *     before hydration.
 */
export function consentModeDefaultScript(): string {
  const denied = JSON.stringify(toGoogleConsent(DENIED_CONSENT));
  return [
    "(function(){",
    "window.dataLayer=window.dataLayer||[];",
    "window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};",
    `gtag('consent','default',${denied});`,
    "gtag('set','ads_data_redaction',true);",
    `var m=document.cookie.match(/(?:^|;\\s*)${CONSENT_COOKIE_NAME}=([^;]*)/);`,
    "if(!m)return;",
    "var v;try{v=decodeURIComponent(m[1]);}catch(e){return;}",
    `var p=/^v(\\d+):a([01]):m([01]):(\\d{1,12})$/.exec(v);`,
    `if(!p||Number(p[1])!==${CONSENT_VERSION})return;`,
    "var ads=p[3]==='1'?'granted':'denied';",
    "gtag('consent','update',{ad_storage:ads,ad_user_data:ads,ad_personalization:ads,analytics_storage:p[2]==='1'?'granted':'denied'});",
    // Returning visitor: hide the server-rendered banner until hydration
    // decides (see ConsentBanner). Display only: consent is not affected.
    "var s=document.createElement('style');",
    `s.textContent='[${CONSENT_PREHYDRATION_ATTR}]{display:none!important}';`,
    "document.head.appendChild(s);",
    "})();",
  ].join("");
}
