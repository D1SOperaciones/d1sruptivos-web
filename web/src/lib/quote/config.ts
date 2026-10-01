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

import { isUpstashConfigured } from "./rate-limit";
import { TURNSTILE_TEST_SECRET_KEY, isTurnstileTestSecret } from "./turnstile";

export interface EmailConfig {
  apiKey: string;
  from: string;
  to: string[];
}

export interface QuoteConfig {
  strict: boolean;
  email: EmailConfig | null;
  crmWebhookUrl: string | null;
  /** Always set: real secret, or Cloudflare's test secret outside production. */
  turnstileSecret: string;
  /** True when the Cloudflare test secret is in use (fallback mode only). */
  turnstileTestMode: boolean;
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

function readTurnstileSecret(strict: boolean): { secret: string | null; test: boolean; problem: string | null } {
  const configured = env("TURNSTILE_SECRET_KEY");
  if (configured) {
    if (strict && isTurnstileTestSecret(configured)) {
      return { secret: null, test: true, problem: "TURNSTILE_SECRET_KEY (Cloudflare test key in production)" };
    }
    return { secret: configured, test: isTurnstileTestSecret(configured), problem: null };
  }
  if (strict) return { secret: null, test: false, problem: "TURNSTILE_SECRET_KEY" };
  return { secret: TURNSTILE_TEST_SECRET_KEY, test: true, problem: null };
}

/**
 * Resolves the configuration for the current request.
 *
 * Strict mode (fail CLOSED, 503) requires:
 *  - email (Resend + addresses): without it the lead would be lost;
 *  - Turnstile secret (real, not a test key): without it the endpoint would
 *    be an open relay for bots.
 * Not hard requirements (logged as errors in production, request continues):
 *  - CRM webhook: the internal email already carries the full lead;
 *  - Upstash: the in-memory limiter still applies per instance and Turnstile
 *    is the real gate. Blocking every prospect because Redis is not set up
 *    would cost real leads for a marginal gain.
 */
export function resolveQuoteConfig(): ConfigResult {
  const strict = isStrictEnvironment();
  const email = readEmailConfig();
  const crm = readCrmWebhookUrl();
  const turnstile = readTurnstileSecret(strict);
  const warnings: string[] = [];

  if (strict && (!email.config || !turnstile.secret)) {
    const missing = [...(email.config ? [] : email.missing)];
    if (turnstile.problem) missing.push(turnstile.problem);
    return { ok: false, missing };
  }
  if (!turnstile.secret) {
    // Unreachable outside strict mode; keeps the type narrow.
    return { ok: false, missing: [turnstile.problem ?? "TURNSTILE_SECRET_KEY"] };
  }
  // A deployed non-production environment (Vercel Preview) with real
  // providers but the always-pass TEST secret would be a public, bot-friendly
  // relay: anyone could make it send confirmations to arbitrary inboxes from
  // our domain. Local dev (no VERCEL_ENV) may still combine both on purpose.
  if (turnstile.test && process.env.VERCEL_ENV && (email.config || crm.url)) {
    return {
      ok: false,
      missing: ["TURNSTILE_SECRET_KEY (real key required when email/CRM are configured on a Vercel deployment)"],
    };
  }
  if (turnstile.test) warnings.push("Turnstile using a Cloudflare TEST secret (not for production)");
  if (!isUpstashConfigured()) {
    warnings.push(
      strict
        ? "UPSTASH_REDIS_REST_URL/TOKEN missing in production: rate limit and de-duplication are per-instance only"
        : "rate limit and de-duplication in memory (no Upstash)",
    );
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
    config: {
      strict,
      email: email.config,
      crmWebhookUrl: crm.url,
      turnstileSecret: turnstile.secret,
      turnstileTestMode: turnstile.test,
    },
    warnings,
  };
}
