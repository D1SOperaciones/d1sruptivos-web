/**
 * POST /api/quote: receives the /cotizar form.
 *
 * Pipeline (each step can short-circuit with a 4xx/5xx JSON error):
 *  1. Content-Type must be application/json          -> 415
 *  2. Origin, if present, must be same-origin        -> 403
 *  3. Rate limit: 5 requests / hour / IP              -> 429 (+ Retry-After)
 *  4. Body <= QUOTE_MAX_BODY_BYTES, valid UTF-8 JSON  -> 413 / 400
 *  5. Shared Zod schema (strict, normalized)         -> 400 (+ fieldErrors)
 *  6. Honeypot empty + minimum fill time             -> 400
 *  7. Provider config (strict in Vercel Production)  -> 503
 *  8. Turnstile token verified with Cloudflare       -> 400 / 503
 *  9. Idempotency claim                              -> 200 duplicate / 409
 * 10. Internal email + CRM in parallel; the lead counts as captured if at
 *     least one real channel succeeded            -> 200 | 502
 * 11. Prospect confirmation, scheduled with `after()` (never blocks/fails
 *     the response), at most 2 per recipient / 24 h (anti email-bombing).
 * 12. Meta Conversions API `Lead`, scheduled with `after()`: once per key
 *     (only on the request that claimed it), only if a real channel took
 *     the lead AND the visitor granted marketing consent (lib/quote/meta-capi.ts).
 *
 * Errors returned to the client are generic; provider details only go to
 * server logs (redacted, see lib/quote/log.ts). Every error-level log is also
 * reported to Sentry without PII (lib/quote/report.ts).
 */
import { after, type NextRequest } from "next/server";
import {
  QUOTE_MAX_BODY_BYTES,
  QUOTE_MIN_FILL_MS,
  quoteRequestSchema,
  toFieldErrors,
} from "@/lib/quote-schema";
import { SITE_URL } from "@/lib/site";
import { resolveQuoteConfig } from "@/lib/quote/config";
import { allowConfirmation } from "@/lib/quote/confirmation-limit";
import { buildGhlPayload, sendLeadToCrm } from "@/lib/quote/crm";
import { sendConfirmationEmail, sendInternalEmail } from "@/lib/quote/email";
import { jsonError, jsonOk, isAllowedOrigin, readBodyWithLimit } from "@/lib/quote/http";
import { claimSubmission, completeSubmission, releaseSubmission } from "@/lib/quote/idempotency";
import { describeError, logQuote, redactQuote } from "@/lib/quote/log";
import { prepareMetaLead } from "@/lib/quote/meta-capi";
import { checkRateLimit, getClientIp } from "@/lib/quote/rate-limit";
import { TURNSTILE_ACTION, allowedTurnstileHostnames, verifyTurnstile } from "@/lib/quote/turnstile";

/**
 * Hard ceiling (seconds) for this function, `after()` work included. Normal
 * worst case is ~15 s (rate limit 2 s + Turnstile 5 s + Redis + Resend / GHL
 * 5 s; the Meta CAPI call runs in `after()` with its own 3 s timeout, in
 * parallel with the confirmation email); the Resend SDK has no timeout of its own, so this bounds a hung call.
 */
export const maxDuration = 30;

const GENERIC_INVALID = "No pudimos procesar tu solicitud. Recarga la página e intenta de nuevo.";

export async function POST(request: NextRequest): Promise<Response> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/json(\s*;|$)/i.test(contentType)) {
    return jsonError(415, "unsupported_media_type", GENERIC_INVALID);
  }

  if (!isAllowedOrigin(request)) {
    return jsonError(403, "forbidden_origin", GENERIC_INVALID);
  }

  const ip = getClientIp(request);
  const rate = await checkRateLimit(ip);
  if (rate.pending) after(rate.pending);
  if (rate.backend === "upstash-failed-open") {
    logQuote("error", "rate limit backend failed, allowing request (fail open)");
  }
  if (!rate.allowed) {
    logQuote("warn", "rate limited", { backend: rate.backend });
    return jsonError(
      429,
      "rate_limited",
      "Recibimos varias solicitudes desde tu conexión. Intenta de nuevo más tarde.",
      { headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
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

  // Bot signals. Same generic 400 as other invalid requests (no hint of which
  // check failed) and nothing is sent.
  if (quote.website !== "") {
    logQuote("warn", "honeypot filled, rejected", { key: quote.idempotencyKey });
    return jsonError(400, "invalid_request", GENERIC_INVALID);
  }
  if (quote.elapsedMs < QUOTE_MIN_FILL_MS) {
    logQuote("warn", "submitted too fast, rejected", {
      key: quote.idempotencyKey,
      elapsedMs: quote.elapsedMs,
    });
    return jsonError(400, "invalid_request", GENERIC_INVALID);
  }

  const resolved = resolveQuoteConfig();
  if (!resolved.ok) {
    logQuote("error", "MISCONFIGURED: refusing to accept quotes", {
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

  if (!quote.turnstileToken) {
    return jsonError(
      400,
      "verification_failed",
      "Completa la verificación de seguridad e intenta de nuevo.",
    );
  }
  const verification = await verifyTurnstile(config.turnstileSecret, quote.turnstileToken, ip, {
    // Cloudflare's test secret returns no action/hostname; real tokens must match.
    action: config.turnstileTestMode ? null : TURNSTILE_ACTION,
    hostnames: config.strict ? allowedTurnstileHostnames(SITE_URL) : null,
  });
  if (!verification.ok) {
    logQuote(verification.reason === "unavailable" ? "error" : "warn", "turnstile rejected", {
      key: quote.idempotencyKey,
      reason: verification.reason,
      codes: verification.codes,
    });
    return verification.reason === "unavailable"
      ? jsonError(
          503,
          "service_unavailable",
          "No pudimos verificar tu envío en este momento. Intenta de nuevo en unos minutos.",
        )
      : jsonError(
          400,
          "verification_failed",
          "La verificación de seguridad expiró o no es válida. Intenta de nuevo.",
        );
  }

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
    logQuote("error", "delivery failed: lead NOT captured (502)", {
      key: quote.idempotencyKey,
      email: emailConfig ? "failed" : "not configured",
      crm: crmUrl ? "failed" : "not configured",
    });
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
        if (!(await allowConfirmation(quote.email))) {
          logQuote("warn", "confirmation skipped: per-recipient limit reached", { key: quote.idempotencyKey });
          return;
        }
        await sendConfirmationEmail(emailConfig, quote);
      } catch (error) {
        logQuote("error", "confirmation email failed", {
          key: quote.idempotencyKey,
          error: describeError(error),
        });
      }
    });
  }

  // Only the request that claimed the key gets here (duplicates returned
  // above), so the CAPI Lead goes out at most once per idempotency key.
  const metaLead = prepareMetaLead({
    request,
    quote,
    claim,
    delivered: emailOk || crmOk,
    ip,
    submittedAt,
    eventSourceUrl: `${SITE_URL}/cotizar`,
    strict: config.strict,
  });
  if (metaLead.send) after(metaLead.run);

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
