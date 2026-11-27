/**
 * Logging helpers for the quote pipeline. SERVER ONLY.
 *
 * Logs never contain the full email, phone or message of a prospect. They
 * carry the idempotency key (to correlate with GHL notes / the backup email)
 * and a redacted summary (enough to find the lead, useless to an attacker).
 */
import type { QuoteRequest } from "@/lib/quote-schema";
import { reportQuoteError } from "./report";

export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length <= 4 ? "***" : `***${digits.slice(-4)}`;
}

export function redactQuote(quote: QuoteRequest) {
  return {
    key: quote.idempotencyKey,
    name: `${quote.name.slice(0, 1)}***`,
    company: quote.company,
    email: maskEmail(quote.email),
    phone: maskPhone(quote.phone),
    services: quote.services,
    budget: quote.budget || null,
    messageLength: quote.message.length,
    utmSource: quote.attribution?.utmSource ?? null,
  };
}

type Level = "info" | "warn" | "error";

/** Errors are also reported to Sentry (without the lead summary; see report.ts). */
export function logQuote(level: Level, event: string, data?: Record<string, unknown>): void {
  const line = `[quote] ${event}`;
  if (level === "error") {
    console.error(line, data ?? "");
    reportQuoteError(event, data);
  } else if (level === "warn") console.warn(line, data ?? "");
  else console.info(line, data ?? "");
}

/** Error description safe for logs (no stack, no request bodies). */
export function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`.slice(0, 300);
  return String(error).slice(0, 300);
}
