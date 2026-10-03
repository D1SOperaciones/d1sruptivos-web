/**
 * Forwards quote pipeline errors to Sentry. SERVER ONLY.
 *
 * Every `logQuote("error", ...)` ends up here (see log.ts): delivery failures
 * (502), MISCONFIGURED (503), provider outages (Turnstile, Upstash, SMTP,
 * GoHighLevel, Meta CAPI). One Sentry issue per event name, so a Sentry alert
 * rule "new issue OR issue seen N times" covers the form (docs/monitoreo.md).
 *
 * No PII: only the idempotency key (UUID reference that correlates with the
 * server logs, the GHL note and the backup email), event-specific flags and redacted
 * provider error descriptions. The masked lead summary that the logs carry
 * is dropped here on purpose: the key is enough to find the lead.
 * No-op when Sentry is not initialized (no DSN).
 */
import * as Sentry from "@sentry/nextjs";
import { scrubText } from "@/lib/monitoring/sentry";

/** Keys never forwarded to Sentry, even though they are already redacted. */
const DROPPED_KEYS = new Set(["lead"]);

export interface QuoteSentryReport {
  message: string;
  fingerprint: string[];
  tags: Record<string, string>;
  context: Record<string, unknown>;
}

function sanitize(value: unknown): unknown {
  if (typeof value === "string") return scrubText(value).slice(0, 300);
  if (Array.isArray(value)) return value.slice(0, 20).map(sanitize);
  if (typeof value === "number" || typeof value === "boolean" || value === null) return value;
  return value === undefined ? undefined : "[object]";
}

/** Pure: builds what is sent to Sentry for a quote error log line. */
export function buildQuoteSentryReport(
  event: string,
  data?: Record<string, unknown>,
): QuoteSentryReport {
  const context: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data ?? {})) {
    if (DROPPED_KEYS.has(key)) continue;
    const clean = sanitize(value);
    if (clean !== undefined) context[key] = clean;
  }
  const tags: Record<string, string> = { area: "quote", "quote.event": event.slice(0, 200) };
  if (typeof data?.key === "string") tags["quote.key"] = data.key.slice(0, 64);
  return {
    message: `[quote] ${event}`,
    fingerprint: ["quote", event],
    tags,
    context,
  };
}

export function reportQuoteError(event: string, data?: Record<string, unknown>): void {
  try {
    const report = buildQuoteSentryReport(event, data);
    Sentry.withScope((scope) => {
      scope.setTags(report.tags);
      scope.setFingerprint(report.fingerprint);
      scope.setContext("quote", report.context);
      Sentry.captureMessage(report.message, "error");
    });
  } catch {
    // Monitoring must never break the quote pipeline.
  }
}
