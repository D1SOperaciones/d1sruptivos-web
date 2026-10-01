/**
 * POST /api/quote: receives the /cotizar form.
 *
 * Pipeline (each step can short-circuit with a 4xx/5xx JSON error):
 *  1. Content-Type must be application/json          -> 415
 *  2. Origin, if present, must be same-origin        -> 403
 *  3. Body <= QUOTE_MAX_BODY_BYTES, valid UTF-8 JSON  -> 413 / 400
 *  4. Shared Zod schema (strict, normalized)         -> 400 (+ fieldErrors)
 *  5. Provider config (strict in Vercel Production)  -> 503
 *  6. Idempotency claim                              -> 200 duplicate / 409
 *  7. Internal email + CRM in parallel; the lead counts as captured if at
 *     least one real channel succeeded            -> 200 | 502
 *  8. Prospect confirmation, scheduled with `after()` (never blocks/fails
 *     the response).
 *
 * Errors returned to the client are generic; provider details only go to
 * server logs (redacted, see lib/quote/log.ts).
 */
import { after, type NextRequest } from "next/server";
import { QUOTE_MAX_BODY_BYTES, quoteRequestSchema, toFieldErrors } from "@/lib/quote-schema";
import { SITE_URL } from "@/lib/site";
import { resolveQuoteConfig } from "@/lib/quote/config";
import { buildGhlPayload, sendLeadToCrm } from "@/lib/quote/crm";
import { sendConfirmationEmail, sendInternalEmail } from "@/lib/quote/email";
import { jsonError, jsonOk, isAllowedOrigin, readBodyWithLimit } from "@/lib/quote/http";
import { claimSubmission, completeSubmission, releaseSubmission } from "@/lib/quote/idempotency";
import { describeError, logQuote, redactQuote } from "@/lib/quote/log";

const GENERIC_INVALID = "No pudimos procesar tu solicitud. Recarga la página e intenta de nuevo.";

export async function POST(request: NextRequest): Promise<Response> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/json(\s*;|$)/i.test(contentType)) {
    return jsonError(415, "unsupported_media_type", GENERIC_INVALID);
  }

  if (!isAllowedOrigin(request)) {
    return jsonError(403, "forbidden_origin", GENERIC_INVALID);
  }

  let raw: string | null;
  try {
    raw = await readBodyWithLimit(request, QUOTE_MAX_BODY_BYTES);
  } catch {
    return jsonError(400, "invalid_request", GENERIC_INVALID);
  }
  if (raw === null) {
    return jsonError(413, "payload_too_large", "Tu mensaje es demasiado largo.");
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return jsonError(400, "invalid_request", GENERIC_INVALID);
  }

  const parsed = quoteRequestSchema.safeParse(json);
  if (!parsed.success) {
    const fieldErrors = toFieldErrors(parsed.error);
    const hasFieldErrors = Object.keys(fieldErrors).length > 0;
    return jsonError(
      400,
      hasFieldErrors ? "validation_failed" : "invalid_request",
      hasFieldErrors ? "Revisa los campos marcados." : GENERIC_INVALID,
      hasFieldErrors ? { fieldErrors } : undefined,
    );
  }
  const quote = parsed.data;

  const resolved = resolveQuoteConfig();
  if (!resolved.ok) {
    logQuote("error", "MISCONFIGURED: refusing to accept quotes in production", {
      missing: resolved.missing,
      key: quote.idempotencyKey,
    });
    return jsonError(
      503,
      "service_unavailable",
      "El formulario no está disponible en este momento. Escríbenos por WhatsApp o redes sociales.",
    );
  }
  const { config, warnings } = resolved;
  for (const warning of warnings) logQuote(config.strict ? "error" : "warn", warning);

  const claim = await claimSubmission(quote.idempotencyKey);
  if (claim === "duplicate-done") {
    logQuote("info", "duplicate submission ignored", { key: quote.idempotencyKey });
    return jsonOk({ ok: true, duplicate: true });
  }
  if (claim === "duplicate-pending") {
    return jsonError(409, "in_progress", "Tu solicitud se está procesando. Espera unos segundos.");
  }

  const submittedAt = new Date();
  const emailConfig = config.email;
  const crmUrl = config.crmWebhookUrl;

  const [emailResult, crmResult] = await Promise.allSettled([
    emailConfig ? sendInternalEmail(emailConfig, quote, submittedAt) : Promise.resolve(null),
    crmUrl
      ? sendLeadToCrm(crmUrl, buildGhlPayload(quote, submittedAt, `${SITE_URL}/cotizar`))
      : Promise.resolve(null),
  ]);

  const emailOk = emailConfig !== null && emailResult.status === "fulfilled";
  const crmOk = crmUrl !== null && crmResult.status === "fulfilled";
  const anyRealChannel = emailConfig !== null || crmUrl !== null;
  const simulated = emailConfig === null || crmUrl === null;

  if (emailResult.status === "rejected") {
    logQuote("error", "internal email failed", {
      key: quote.idempotencyKey,
      error: describeError(emailResult.reason),
      crmDelivered: crmOk,
    });
  }
  if (crmResult.status === "rejected") {
    // The lead is NOT lost: it is in the internal email (if that succeeded).
    logQuote("error", "CRM webhook failed", {
      key: quote.idempotencyKey,
      error: describeError(crmResult.reason),
      emailDelivered: emailOk,
      lead: redactQuote(quote),
    });
  }

  const captured = anyRealChannel ? emailOk || crmOk : !config.strict;
  if (!captured) {
    await releaseSubmission(quote.idempotencyKey);
    return jsonError(
      502,
      "delivery_failed",
      "No pudimos enviar tu solicitud. Intenta de nuevo en unos minutos.",
    );
  }

  await completeSubmission(quote.idempotencyKey);

  if (emailConfig) {
    after(async () => {
      try {
        await sendConfirmationEmail(emailConfig, quote);
      } catch (error) {
        logQuote("error", "confirmation email failed", {
          key: quote.idempotencyKey,
          error: describeError(error),
        });
      }
    });
  }

  if (simulated && !config.strict) {
    logQuote("info", "SIMULATED delivery (fallback mode, nothing real was sent for missing providers)", {
      email: emailConfig ? (emailOk ? "sent" : "failed") : "simulated",
      crm: crmUrl ? (crmOk ? "sent" : "failed") : "simulated",
      confirmation: emailConfig ? "scheduled" : "simulated",
      lead: redactQuote(quote),
    });
    return jsonOk({ ok: true, simulated: true });
  }

  logQuote("info", "quote delivered", {
    key: quote.idempotencyKey,
    email: emailOk,
    crm: crmOk,
  });
  return jsonOk({ ok: true });
}
