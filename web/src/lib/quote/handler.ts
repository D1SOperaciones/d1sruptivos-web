/**
 * POST /api/quote pipeline (the route file only re-exports it). SERVER ONLY.
 *
 * Each step can short-circuit with a 4xx/5xx JSON error:
 *  1. Content-Type must be application/json          -> 415
 *  2. Origin, if present, must be same-origin        -> 403
 *  3. Rate limit: 5 requests / hour / IP              -> 429 (+ Retry-After)
 *  4. Body <= QUOTE_MAX_BODY_BYTES, valid UTF-8 JSON  -> 413 / 400
 *  5. Shared Zod schema (strict, normalized)         -> 400 (+ fieldErrors)
 *  6. Honeypot empty + minimum fill time             -> 400
 *  7. Provider config (strict when deployed)         -> 503
 *  8. Turnstile token verified with Cloudflare       -> 400 / 503
 *  9. Idempotency claim                              -> 200 duplicate / 409
 * 10. Delivery chain: GHL API -> GHL webhook -> backup email (lib/quote/deliver.ts)
 *                                                    -> 200 | 502
 * 11. After the response (`after()`): GHL tags + note (API path only) and the
 *     Meta Conversions API `Lead` (once per key, only if a real channel took
 *     the lead AND the visitor granted marketing consent; lib/quote/meta-capi.ts).
 *
 * The confirmation to the prospect is NOT sent from here: the GHL workflow
 * "Lead web" sends it (docs/cotizar-backend.md).
 *
 * Errors returned to the client are generic; provider details only go to
 * server logs (redacted, see lib/quote/log.ts). Every error-level log is also
 * reported to Sentry without PII (lib/quote/report.ts).
 */
import { after, type NextRequest } from "next/server";
import {
  QUOTE_HONEYPOT_FIELD,
  QUOTE_MAX_BODY_BYTES,
  QUOTE_MIN_FILL_MS,
  quoteRequestSchema,
  toFieldErrors,
} from "@/lib/quote-schema";
import { SITE_URL } from "@/lib/site";
import { isStrictEnvironment, resolveQuoteConfig } from "./config";
import { deliverLead, type DeliveryDeps } from "./deliver";
import type { QuoteLead } from "./ghl-api";
import { jsonError, jsonOk, isAllowedOrigin, readBodyWithLimit, siteOrigins } from "./http";
import { claimSubmission, completeSubmission, releaseSubmission } from "./idempotency";
import { describeError, logQuote, redactQuote } from "./log";
import { prepareMetaLead } from "./meta-capi";
import { checkRateLimit, getClientIp, type RateLimitBucket } from "./rate-limit";
import { TURNSTILE_ACTION, allowedTurnstileHostnames, verifyTurnstile } from "./turnstile";

const GENERIC_INVALID = "No pudimos procesar tu solicitud. Recarga la página e intenta de nuevo.";

type Task = Promise<unknown> | (() => Promise<unknown>);

export interface QuoteHandlerDeps extends DeliveryDeps {
  /** Defaults to Next's `after()`. Tests collect the tasks instead. */
  schedule?: (task: Task) => void;
  /** Defaults to Cloudflare siteverify. */
  verifyTurnstile?: typeof verifyTurnstile;
}

/** Wraps a scheduled task so a failure is logged and never escapes. */
function safely(task: () => Promise<unknown>, event: string, key: string): () => Promise<void> {
  return async () => {
    try {
      await task();
    } catch (error) {
      logQuote("error", event, { key, error: describeError(error) });
    }
  };
}

/** Checks one rate-limit bucket; returns the 429 response when blocked. */
async function enforceRateLimit(
  ip: string,
  bucket: RateLimitBucket,
  schedule: (task: Task) => void,
): Promise<Response | null> {
  const rate = await checkRateLimit(ip, bucket);
  if (rate.pending) schedule(rate.pending);
  if (rate.backend === "upstash-failed-open") {
    logQuote("error", "rate limit backend failed, allowing request (fail open)", { bucket });
  }
  if (rate.allowed) return null;
  logQuote("warn", "rate limited", { backend: rate.backend, bucket });
  return jsonError(
    429,
    "rate_limited",
    "Recibimos varias solicitudes desde tu conexión. Intenta de nuevo más tarde.",
    { headers: { "Retry-After": String(rate.retryAfterSeconds) } },
  );
}

export async function handleQuote(request: NextRequest, deps: QuoteHandlerDeps = {}): Promise<Response> {
  const schedule = deps.schedule ?? after;
  const verify = deps.verifyTurnstile ?? verifyTurnstile;

  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/json(\s*;|$)/i.test(contentType)) {
    return jsonError(415, "unsupported_media_type", GENERIC_INVALID);
  }

  if (!isAllowedOrigin(request, siteOrigins(SITE_URL))) {
    return jsonError(403, "forbidden_origin", GENERIC_INVALID);
  }

  const ip = getClientIp(request);
  if (ip === "unknown" && isStrictEnvironment()) {
    // Behind Hostinger's proxy this means TRUSTED_PROXY_HOPS is wrong or the
    // proxy stopped sending X-Forwarded-For: every such request shares one bucket.
    logQuote("warn", "client IP unavailable (check TRUSTED_PROXY_HOPS / X-Forwarded-For)");
  }
  // Flood guard on every request. The 5/hour submission limit is applied
  // further down, only to submissions that passed every check.
  const attemptLimited = await enforceRateLimit(ip, "attempt", schedule);
  if (attemptLimited) return attemptLimited;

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
  if (quote[QUOTE_HONEYPOT_FIELD] !== "") {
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
  const verification = await verify(config.turnstileSecret, quote.turnstileToken, ip, {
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

  // New, verified submission: this is what the 5/hour limit counts. Release
  // the claim when blocked so the same submission can be retried later.
  const submissionLimited = await enforceRateLimit(ip, "submission", schedule);
  if (submissionLimited) {
    await releaseSubmission(quote.idempotencyKey);
    return submissionLimited;
  }

  const submittedAt = new Date();
  const lead: QuoteLead = { quote, submittedAt, siteUrl: SITE_URL, pageUrl: `${SITE_URL}/cotizar` };
  const anyChannel = !!(config.ghlApi || config.ghlWebhookUrl || config.fallbackEmail);

  if (!anyChannel) {
    // Only reachable outside deployed environments (config returns 503 there).
    await completeSubmission(quote.idempotencyKey);
    logQuote("info", "SIMULATED delivery (no channel configured, nothing was sent)", {
      lead: redactQuote(quote),
    });
    return jsonOk({ ok: true, simulated: true });
  }

  const outcome = await deliverLead(config, lead, deps);
  if (!outcome.delivered) {
    logQuote("error", "delivery failed: lead NOT captured (502)", {
      key: quote.idempotencyKey,
      ghlApi: outcome.ghlApi,
      webhook: outcome.webhook,
      email: outcome.email,
      lead: redactQuote(quote),
    });
    await releaseSubmission(quote.idempotencyKey);
    return jsonError(
      502,
      "delivery_failed",
      "No pudimos enviar tu solicitud. Intenta de nuevo en unos minutos.",
    );
  }

  await completeSubmission(quote.idempotencyKey);

  if (outcome.followUp) {
    schedule(safely(outcome.followUp, "GHL follow-up crashed", quote.idempotencyKey));
  }

  // Only the request that claimed the key gets here (duplicates returned
  // above), so the CAPI Lead goes out at most once per idempotency key.
  const metaLead = prepareMetaLead({
    request,
    quote,
    claim,
    delivered: outcome.delivered,
    ip,
    submittedAt,
    eventSourceUrl: `${SITE_URL}/cotizar`,
    strict: config.strict,
  });
  if (metaLead.send) schedule(metaLead.run);

  logQuote("info", "quote delivered", {
    key: quote.idempotencyKey,
    channel: outcome.channel,
    ghlApi: outcome.ghlApi,
    webhook: outcome.webhook,
    email: outcome.email,
  });
  return jsonOk({ ok: true });
}
