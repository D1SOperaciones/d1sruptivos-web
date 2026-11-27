/**
 * POST /api/quote: receives the /cotizar form. The whole pipeline (antispam,
 * validation, GoHighLevel delivery, backup email, Meta CAPI) lives in
 * lib/quote/handler.ts so it can be unit-tested with injected transports.
 */
import type { NextRequest } from "next/server";
import { handleQuote } from "@/lib/quote/handler";

/**
 * Hard ceiling (seconds) for this function, `after()` work included, on
 * platforms that enforce it (Vercel). Worst case of the visitor path is
 * ~29 s: rate limit 2 s + Turnstile 5 s + Redis 1.5 s + GHL API 8 s +
 * webhook 4 s + backup SMTP 9 s; the GHL tags/note and Meta CAPI run in
 * `after()` with their own short timeouts. On a Node server (Hostinger)
 * the per-call timeouts above are what bound the request.
 */
export const maxDuration = 40;

export function POST(request: NextRequest): Promise<Response> {
  return handleQuote(request);
}
