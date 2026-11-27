/**
 * Backup email to the team over SMTP (nodemailer). SERVER ONLY.
 *
 * Only sent when GoHighLevel did not take the lead (API and webhook failed,
 * or neither is configured). The prospect confirmation is NOT sent from
 * here anymore: the GHL workflow "Lead web" does it.
 *
 * Works with any SMTP server: Google Workspace (smtp.gmail.com, app
 * password) today, or a Hostinger mailbox (smtp.hostinger.com) later.
 *
 * Header-injection hardening: the subject is built from normalized
 * single-line fields, CR/LF and other control characters are stripped and
 * the length is clamped; Reply-To is the validated prospect address and is
 * re-checked here (no spaces, commas or angle brackets: exactly one address).
 * nodemailer encodes headers itself (second layer). File and URL access are
 * disabled on the transport (no attachment can read the server disk or SSRF).
 */
import { render } from "@react-email/components";
import nodemailer from "nodemailer";
import QuoteInternalEmail from "@/emails/QuoteInternalEmail";
import type { SmtpConfig } from "./config";
import type { QuoteLead } from "./ghl-api";

export const SMTP_CONNECTION_TIMEOUT_MS = 5000;
export const SMTP_SOCKET_TIMEOUT_MS = 8000;
/** Ceiling for the whole send (connect + TLS + auth + DATA). */
export const SMTP_SEND_DEADLINE_MS = 9000;

const SAFE_ADDRESS = /^[^\s<>@",;]+@[^\s<>@",;]+\.[^\s<>@",;]+$/;

/** Strips anything that could break a header and clamps the length. */
export function safeHeaderValue(value: string, max = 150): string {
  const clean = value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Mexico_City",
  }).format(date);
}

/** Why the backup email is being sent (shown at the top of the email). */
export type FallbackReason = "ghl_failed" | "ghl_not_configured";

const NOTICES: Record<FallbackReason, string> = {
  ghl_failed:
    "Respaldo: GoHighLevel no recibió este lead (falló la API y/o el webhook). Cárgalo a mano en el CRM y avisa a quien administre el sitio.",
  ghl_not_configured:
    "Respaldo: GoHighLevel no está conectado al sitio, así que este lead NO está en el CRM. Cárgalo a mano.",
};

/** Minimal surface of a nodemailer transporter (injectable in tests). */
export interface SmtpTransportLike {
  sendMail(message: {
    from: string;
    to: string[];
    replyTo: string;
    subject: string;
    html: string;
    text: string;
    headers: Record<string, string>;
  }): Promise<{ messageId?: string }>;
  close(): void;
}

export type SmtpTransportFactory = (config: SmtpConfig) => SmtpTransportLike;

export const createSmtpTransport: SmtpTransportFactory = (config) =>
  nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: config.requireTls,
    auth: config.auth ?? undefined,
    connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
    greetingTimeout: SMTP_CONNECTION_TIMEOUT_MS,
    socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
    disableFileAccess: true,
    disableUrlAccess: true,
    tls: { minVersion: "TLSv1.2", servername: config.host },
  });

class EmailSendError extends Error {
  constructor(detail: string) {
    super(`backup email: ${detail}`);
    this.name = "EmailSendError";
  }
}

/** SMTP error description without addresses, credentials or server banners. */
function describeSmtpError(error: unknown): string {
  if (!(error instanceof Error)) return "unknown error";
  const { code, responseCode, command } = error as Error & {
    code?: unknown;
    responseCode?: unknown;
    command?: unknown;
  };
  const parts = [
    typeof code === "string" ? code : null,
    typeof responseCode === "number" ? `SMTP ${responseCode}` : null,
    typeof command === "string" ? command.split(" ")[0] : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : error.name;
}

export function fallbackNotice(reason: FallbackReason): string {
  return NOTICES[reason];
}

/** Subject of the backup email: single line, no control characters, clamped. */
export function buildFallbackSubject(lead: QuoteLead): string {
  return safeHeaderValue(`[Respaldo] Nueva cotización: ${lead.quote.company} (${lead.quote.name})`);
}

export interface RenderedEmail {
  html: string;
  text: string;
}

/** React Email template -> HTML + plain text (all values escaped by React). */
export async function renderInternalEmail(lead: QuoteLead, reason: FallbackReason): Promise<RenderedEmail> {
  const { quote } = lead;
  const element = QuoteInternalEmail({
    name: quote.name,
    company: quote.company,
    email: quote.email,
    phone: quote.phone,
    services: quote.services,
    budget: quote.budget,
    message: quote.message,
    submittedAt: formatDate(lead.submittedAt),
    reference: quote.idempotencyKey,
    notice: NOTICES[reason],
    attribution: quote.attribution,
    siteUrl: lead.siteUrl,
  });
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  return { html, text };
}

export interface FallbackEmailOptions {
  transportFactory?: SmtpTransportFactory;
  deadlineMs?: number;
  /**
   * Test-only: replaces the React Email render (the Playwright runner
   * compiles JSX for component testing, so React cannot render the template
   * inside unit tests).
   */
  render?: (lead: QuoteLead, reason: FallbackReason) => Promise<RenderedEmail>;
}

export async function sendFallbackEmail(
  config: SmtpConfig,
  lead: QuoteLead,
  reason: FallbackReason,
  options: FallbackEmailOptions = {},
): Promise<string | null> {
  const replyTo = lead.quote.email;
  if (!SAFE_ADDRESS.test(replyTo) || replyTo.length > 254) {
    throw new EmailSendError("unsafe reply-to address");
  }
  const subject = buildFallbackSubject(lead);
  const { html, text } = await (options.render ?? renderInternalEmail)(lead, reason);
  const transport = (options.transportFactory ?? createSmtpTransport)(config);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new EmailSendError("deadline exceeded")),
        options.deadlineMs ?? SMTP_SEND_DEADLINE_MS,
      );
    });
    const info = await Promise.race([
      transport.sendMail({
        from: config.from,
        to: config.to,
        replyTo,
        subject,
        html,
        text,
        headers: { "X-D1S-Quote-Ref": lead.quote.idempotencyKey },
      }),
      deadline,
    ]);
    return typeof info.messageId === "string" ? info.messageId : null;
  } catch (error) {
    if (error instanceof EmailSendError) throw error;
    throw new EmailSendError(describeSmtpError(error));
  } finally {
    if (timer) clearTimeout(timer);
    transport.close();
  }
}
