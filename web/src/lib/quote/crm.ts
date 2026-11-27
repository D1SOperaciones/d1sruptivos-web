/**
 * GoHighLevel Inbound Webhook (plan B). SERVER ONLY.
 *
 * Used when there is no API token (`GHL_PRIVATE_TOKEN`), or when the API
 * failed. Sends a flat JSON payload (documented in docs/cotizar-backend.md)
 * to the workflow trigger URL in `GHL_WEBHOOK_URL`; the GHL workflow creates
 * the contact and the opportunity. Hard timeout, no redirects, no retry
 * (a timed-out webhook may still have fired the workflow).
 */
import type { QuoteLead } from "./ghl-api";
import { buildGhlTags } from "./ghl-api";

export const CRM_TIMEOUT_MS = 4000;

/** Flat payload so GHL's "Inbound Webhook" trigger can map each key. */
export interface GhlLeadPayload {
  source: "website_cotizar";
  submitted_at: string;
  reference: string;
  first_name: string;
  last_name: string;
  full_name: string;
  company_name: string;
  email: string;
  phone: string;
  services: string;
  budget: string;
  message: string;
  page_url: string;
  /** Comma-separated: "web, cotizar[, utm:<source>]". */
  tags: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_term: string;
  utm_content: string;
  gclid: string;
  fbclid: string;
  landing_page: string;
  referrer: string;
}

export function buildGhlPayload(lead: QuoteLead): GhlLeadPayload {
  const { quote } = lead;
  const a = quote.attribution ?? {};
  const [first, ...rest] = quote.name.split(" ");
  return {
    source: "website_cotizar",
    submitted_at: lead.submittedAt.toISOString(),
    reference: quote.idempotencyKey,
    first_name: first ?? quote.name,
    last_name: rest.join(" "),
    full_name: quote.name,
    company_name: quote.company,
    email: quote.email,
    phone: quote.phone,
    services: quote.services.join(", "),
    budget: quote.budget,
    message: quote.message,
    page_url: lead.pageUrl,
    tags: buildGhlTags(quote).join(", "),
    utm_source: a.utmSource ?? "",
    utm_medium: a.utmMedium ?? "",
    utm_campaign: a.utmCampaign ?? "",
    utm_term: a.utmTerm ?? "",
    utm_content: a.utmContent ?? "",
    gclid: a.gclid ?? "",
    fbclid: a.fbclid ?? "",
    landing_page: a.landingPage ? `${lead.siteUrl}${a.landingPage}` : "",
    referrer: a.referrer ?? "",
  };
}

export async function sendLeadToCrm(
  webhookUrl: string,
  payload: GhlLeadPayload,
  timeoutMs: number = CRM_TIMEOUT_MS,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
      redirect: "error",
    });
  } catch (error) {
    // Never echo the URL (it authorizes writes into the CRM).
    const name = error instanceof Error ? error.name : "";
    throw new Error(`GHL webhook ${name === "TimeoutError" || name === "AbortError" ? "timeout" : "network error"}`);
  }
  await res.body?.cancel().catch(() => {});
  if (!res.ok) {
    throw new Error(`GHL webhook responded ${res.status}`);
  }
}
