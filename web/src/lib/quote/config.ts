/**
 * Server-side configuration for the /cotizar pipeline. SERVER ONLY: reads
 * secrets from `process.env`. Never import this from a client component.
 *
 * Modes:
 *  - strict (Vercel Production, `VERCEL_ENV=production`): every required
 *    provider must be configured. If one is missing, the endpoint answers 503
 *    and logs an error. It never pretends a quote was delivered.
 *  - fallback (local dev, `next start`, Vercel Preview): a missing provider is
 *    replaced by a console log and the response is flagged `simulated: true`.
 */

export interface EmailConfig {
  apiKey: string;
  from: string;
  to: string[];
}

export interface QuoteConfig {
  strict: boolean;
  email: EmailConfig | null;
  crmWebhookUrl: string | null;
}

/** Vercel Production is the only environment where fallbacks are forbidden. */
export function isStrictEnvironment(): boolean {
  return process.env.VERCEL_ENV === "production";
}

function env(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

/** Accepts "Name <addr@domain>" or "addr@domain" without CR/LF. */
const SENDER_PATTERN = /^(?:[^<>\r\n"]{1,80} <[^\s<>@",;]+@[^\s<>@",;]+\.[^\s<>@",;]+>|[^\s<>@",;]+@[^\s<>@",;]+\.[^\s<>@",;]+)$/;
const ADDRESS_PATTERN = /^[^\s<>@",;]+@[^\s<>@",;]+\.[^\s<>@",;]+$/;

function readEmailConfig(): { config: EmailConfig | null; missing: string[] } {
  const apiKey = env("RESEND_API_KEY");
  const from = env("QUOTE_FROM_EMAIL");
  const toRaw = env("QUOTE_TO_EMAIL");
  const missing: string[] = [];
  if (!apiKey) missing.push("RESEND_API_KEY");
  if (!from) missing.push("QUOTE_FROM_EMAIL");
  else if (!SENDER_PATTERN.test(from)) missing.push("QUOTE_FROM_EMAIL (invalid format)");
  const to = (toRaw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (to.length === 0) missing.push("QUOTE_TO_EMAIL");
  else if (!to.every((addr) => ADDRESS_PATTERN.test(addr))) {
    missing.push("QUOTE_TO_EMAIL (invalid format)");
  }
  if (missing.length > 0 || !apiKey || !from) return { config: null, missing };
  return { config: { apiKey, from, to }, missing };
}

function readCrmWebhookUrl(): { url: string | null; problem: string | null } {
  const raw = env("GHL_WEBHOOK_URL");
  if (!raw) return { url: null, problem: "GHL_WEBHOOK_URL" };
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return { url: null, problem: "GHL_WEBHOOK_URL (must be https)" };
    return { url: url.toString(), problem: null };
  } catch {
    return { url: null, problem: "GHL_WEBHOOK_URL (invalid URL)" };
  }
}

export type ConfigResult =
  | { ok: true; config: QuoteConfig; warnings: string[] }
  | { ok: false; missing: string[] };

/**
 * Resolves the configuration for the current request.
 *
 * Strict mode requires email (Resend + addresses). The CRM webhook is NOT a
 * hard requirement: the internal email already carries the full lead, so a
 * missing/broken CRM is logged loudly but does not block the visitor.
 */
export function resolveQuoteConfig(): ConfigResult {
  const strict = isStrictEnvironment();
  const email = readEmailConfig();
  const crm = readCrmWebhookUrl();
  const warnings: string[] = [];

  if (strict && !email.config) {
    return { ok: false, missing: email.missing };
  }
  if (!email.config) warnings.push(`email simulated (missing: ${email.missing.join(", ")})`);
  if (!crm.url) {
    warnings.push(
      strict
        ? `CRM disabled in production (missing: ${crm.problem}); leads only reach the internal email`
        : `CRM simulated (missing: ${crm.problem})`,
    );
  }

  return {
    ok: true,
    config: { strict, email: email.config, crmWebhookUrl: crm.url },
    warnings,
  };
}
