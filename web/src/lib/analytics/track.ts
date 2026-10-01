/**
 * The ONLY entry point for analytics / conversion events.
 *
 *   import { track } from "@/lib/analytics/track";
 *   track("click_whatsapp", { location: "floating_button" });
 *
 * Rules enforced here (callers do not need to care):
 *  - Nothing is sent without consent for the category (GA4 -> analytics).
 *  - Without a configured GA4 ID nothing is sent; in `next dev` the event is
 *    logged to the console instead.
 *  - Never pass personal data (name, email, phone, message, free text typed
 *    by the visitor). The typed params below only allow safe fields.
 *
 * Browser-only: call it from event handlers / effects in Client Components.
 */
import { hasConsent } from "@/lib/consent/browser";
import { GA_MEASUREMENT_ID, IS_DEV } from "./config";

/** Events and their params (input shape, before GA4 serialization). */
export interface AnalyticsEventMap {
  /** Successful POST /api/quote (real or simulated). Selected options only. */
  generate_lead: { services: readonly string[]; budget: string };
  /** Click on a WhatsApp link/button. */
  click_whatsapp: { location: string };
  /** Click on a link to /portafolio/[slug]. */
  view_case: { case_slug: string; location: string };
  /** Click on a tel: or mailto: link. */
  click_contact: { method: "phone" | "email"; location: string };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;

type GaParams = Record<string, string | number>;

/** GA4 truncates event parameter values at 100 characters. */
const MAX_PARAM_LENGTH = 100;

function clip(value: string): string {
  return value.length > MAX_PARAM_LENGTH ? value.slice(0, MAX_PARAM_LENGTH) : value;
}

const toGaParams: { [E in AnalyticsEventName]: (params: AnalyticsEventMap[E]) => GaParams } = {
  generate_lead: ({ services, budget }) => ({
    services: clip(services.join(", ")),
    budget: clip(budget || "not_specified"),
  }),
  click_whatsapp: ({ location }) => ({ location: clip(location) }),
  view_case: ({ case_slug, location }) => ({
    case_slug: clip(case_slug),
    location: clip(location),
  }),
  click_contact: ({ method, location }) => ({ method, location: clip(location) }),
};

function devLog(event: string, params: unknown, outcome: string): void {
  if (IS_DEV) console.info(`[analytics] ${event} (${outcome})`, params);
}

function sendToGa4(event: AnalyticsEventName, params: GaParams): void {
  if (!GA_MEASUREMENT_ID) {
    devLog(event, params, "GA4 not configured: not sent");
    return;
  }
  if (!hasConsent("analytics")) {
    devLog(event, params, "no analytics consent: not sent");
    return;
  }
  window.gtag?.("event", event, params);
  devLog(event, params, "sent to GA4");
}

export function track<E extends AnalyticsEventName>(event: E, params: AnalyticsEventMap[E]): void {
  if (typeof window === "undefined") return;
  const serialize = toGaParams[event] as (p: AnalyticsEventMap[E]) => GaParams;
  sendToGa4(event, serialize(params));
}
