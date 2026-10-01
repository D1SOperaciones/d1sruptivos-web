/**
 * GoHighLevel (LeadConnector) Inbound Webhook. SERVER ONLY.
 *
 * Sends a flat JSON payload (documented in docs/cotizar-backend.md) to the
 * workflow trigger URL in `GHL_WEBHOOK_URL`. Hard timeout: 5 s. Errors are
 * thrown to the caller, which logs them without failing the visitor request
 * (the internal email still carries the full lead).
 */
import type { QuoteRequest } from "@/lib/quote-schema";

export const CRM_TIMEOUT_MS = 5000;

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
}

export function buildGhlPayload(quote: QuoteRequest, submittedAt: Date, pageUrl: string): GhlLeadPayload {
  const [first, ...rest] = quote.name.split(" ");
  return {
    source: "website_cotizar",
    submitted_at: submittedAt.toISOString(),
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
    page_url: pageUrl,
  };
}

export async function sendLeadToCrm(webhookUrl: string, payload: GhlLeadPayload): Promise<void> {
  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(CRM_TIMEOUT_MS),
    cache: "no-store",
    redirect: "error",
  });
  if (!res.ok) {
    throw new Error(`GHL webhook responded ${res.status}`);
  }
}
