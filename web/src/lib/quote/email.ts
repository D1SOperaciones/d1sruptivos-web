/**
 * Transactional email for /cotizar via Resend. SERVER ONLY.
 *
 * Header-injection hardening: the subject is built from normalized
 * single-line fields (no CR/LF) and clamped; Reply-To is the validated email
 * and is re-checked here. Resend receives JSON (not raw SMTP headers), which
 * is a second layer of protection.
 */
import { render } from "@react-email/components";
import { Resend } from "resend";
import QuoteConfirmationEmail from "@/emails/QuoteConfirmationEmail";
import QuoteInternalEmail from "@/emails/QuoteInternalEmail";
import type { QuoteRequest } from "@/lib/quote-schema";
import type { EmailConfig } from "./config";

const SAFE_ADDRESS = /^[^\s<>@",;]+@[^\s<>@",;]+\.[^\s<>@",;]+$/;

/** Strips anything that could break a header and clamps the length. */
export function safeHeaderValue(value: string, max = 150): string {
  const clean = value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Letters (any script), combining marks, inner apostrophes / hyphens / dots. */
const SAFE_FIRST_NAME = /^\p{L}[\p{L}\p{M}'’.-]*$/u;
const FIRST_NAME_MAX = 24;

/**
 * First name echoed in the prospect confirmation, or `null` to use a generic
 * greeting. Anti-relay: the confirmation goes to an address the visitor
 * typed, so anything that is not plainly a name (digits, "/", ":", "@",
 * "www", a dot followed by letters like "evil.com", over-long tokens) is
 * dropped. Otherwise an attacker could send "¡Gracias, bit.ly/premio!" from
 * our domain to any inbox.
 */
export function firstNameOf(name: string): string | null {
  const first = name.trim().split(/\s+/)[0] ?? "";
  if (first.length === 0 || first.length > FIRST_NAME_MAX) return null;
  if (!SAFE_FIRST_NAME.test(first)) return null;
  // "J." is an initial; "evil.com" or "a.b" looks like a domain.
  if (/\.\p{L}/u.test(first) || /^www/i.test(first)) return null;
  return first;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Mexico_City",
  }).format(date);
}

class EmailSendError extends Error {
  constructor(kind: string, detail: string) {
    super(`${kind}: ${detail}`);
    this.name = "EmailSendError";
  }
}

export async function sendInternalEmail(
  config: EmailConfig,
  quote: QuoteRequest,
  submittedAt: Date,
): Promise<string> {
  if (!SAFE_ADDRESS.test(quote.email)) {
    throw new EmailSendError("internal", "unsafe reply-to address");
  }
  const element = QuoteInternalEmail({
    name: quote.name,
    company: quote.company,
    email: quote.email,
    phone: quote.phone,
    services: quote.services,
    budget: quote.budget,
    message: quote.message,
    submittedAt: formatDate(submittedAt),
    reference: quote.idempotencyKey,
  });
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);

  const resend = new Resend(config.apiKey);
  const { data, error } = await resend.emails.send(
    {
      from: config.from,
      to: config.to,
      replyTo: quote.email,
      subject: safeHeaderValue(`Nueva cotización: ${quote.company} (${quote.name})`),
      html,
      text,
      tags: [{ name: "type", value: "quote_internal" }],
    },
    { idempotencyKey: `quote-internal/${quote.idempotencyKey}` },
  );
  if (error || !data) {
    throw new EmailSendError("internal", `${error?.name ?? "unknown"} (${error?.statusCode ?? "?"})`);
  }
  return data.id;
}

export async function sendConfirmationEmail(
  config: EmailConfig,
  quote: QuoteRequest,
): Promise<string> {
  if (!SAFE_ADDRESS.test(quote.email)) {
    throw new EmailSendError("confirmation", "unsafe recipient address");
  }
  const element = QuoteConfirmationEmail({
    firstName: firstNameOf(quote.name),
    services: quote.services,
  });
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);

  const resend = new Resend(config.apiKey);
  const { data, error } = await resend.emails.send(
    {
      from: config.from,
      to: [quote.email],
      replyTo: config.to[0],
      subject: "Recibimos tu solicitud de cotización · D1SRUPTIVOS",
      html,
      text,
      tags: [{ name: "type", value: "quote_confirmation" }],
    },
    { idempotencyKey: `quote-confirmation/${quote.idempotencyKey}` },
  );
  if (error || !data) {
    throw new EmailSendError("confirmation", `${error?.name ?? "unknown"} (${error?.statusCode ?? "?"})`);
  }
  return data.id;
}
