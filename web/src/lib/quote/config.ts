/**
 * Server-side configuration for the /cotizar pipeline. SERVER ONLY: reads
 * secrets from `process.env`. Never import this from a client component.
 *
 * Delivery channels (see lib/quote/deliver.ts for the order):
 *  1. GoHighLevel API v2 (Private Integration token): contact + opportunity.
 *  2. GoHighLevel Inbound Webhook (plan B): a GHL workflow does the rest.
 *  3. Backup email to the team over SMTP: only if GHL failed completely.
 *
 * Modes (host-agnostic, from `APP_ENV`, see lib/env.ts):
 *  - strict (deployed: production or staging): at least one real channel and
 *    a real Turnstile secret are required. Otherwise the endpoint answers 503
 *    and logs an error. It never pretends a quote was delivered.
 *  - fallback (local dev: `next dev`, or APP_ENV=development declared
 *    explicitly): with no channel at all, the lead is logged (redacted) and
 *    the response is flagged `simulated: true`.
 *  - a production server with APP_ENV missing (build and runtime) or
 *    contradicting the build always answers 503 (`deploymentEnvProblem`).
 */

import { getExplicitAppEnv, isDeployed, parseAppEnv } from "@/lib/env";
import type { GhlApiConfig } from "./ghl-api";
import { isUpstashConfigured } from "./rate-limit";
import { TURNSTILE_TEST_SECRET_KEY, isTurnstileTestSecret } from "./turnstile";

export interface SmtpConfig {
  host: string;
  port: number;
  /** Implicit TLS (port 465). */
  secure: boolean;
  /** STARTTLS mandatory when not `secure` (always in deployed environments). */
  requireTls: boolean;
  /** Both set or both null (some relays authenticate by IP). */
  auth: { user: string; pass: string } | null;
  /** "Name <address>" or "address", already validated. */
  from: string;
  to: string[];
}

export interface QuoteConfig {
  strict: boolean;
  ghlApi: GhlApiConfig | null;
  ghlWebhookUrl: string | null;
  fallbackEmail: SmtpConfig | null;
  /** Always set: real secret, or Cloudflare's test secret outside deployed envs. */
  turnstileSecret: string;
  /** True when the Cloudflare test secret is in use (fallback mode only). */
  turnstileTestMode: boolean;
}

/**
 * Why a server that resolves to "development" must still refuse quotes, or
 * `null` when the environment is consistent:
 *  - the build was made for production / staging (NEXT_PUBLIC_APP_ENV is
 *    inlined at build time) but the runtime APP_ENV says development;
 *  - a production server (`next start` / standalone: NODE_ENV=production)
 *    never declared its environment (APP_ENV forgotten in hPanel at build
 *    AND at runtime).
 * Only `next dev`, or a server that explicitly declares APP_ENV=development
 * (local, CI, E2E), may simulate deliveries.
 */
export function deploymentEnvProblem(): string | null {
  if (isDeployed()) return null;
  const built = parseAppEnv(process.env.NEXT_PUBLIC_APP_ENV);
  if (built === "production" || built === "staging") {
    return `APP_ENV (runtime value contradicts this ${built} build)`;
  }
  if (process.env.NODE_ENV === "production" && getExplicitAppEnv() === null) {
    return "APP_ENV (not declared on this production server)";
  }
  return null;
}

/**
 * Deployed environments (production and staging) never use fallbacks; a
 * production server with a missing or contradictory APP_ENV is treated the
 * same way (fail closed, see `deploymentEnvProblem`).
 */
export function isStrictEnvironment(): boolean {
  return isDeployed() || deploymentEnvProblem() !== null;
}

function env(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

/** Accepts "Name <addr@domain>" or "addr@domain" without CR/LF. */
const SENDER_PATTERN = /^(?:[^<>\r\n"]{1,80} <[^\s<>@",;]+@[^\s<>@",;]+\.[^\s<>@",;]+>|[^\s<>@",;]+@[^\s<>@",;]+\.[^\s<>@",;]+)$/;
const ADDRESS_PATTERN = /^[^\s<>@",;]+@[^\s<>@",;]+\.[^\s<>@",;]+$/;
/** GHL ids: location / pipeline (20-char alnum) and stage (UUID). */
const GHL_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const HOSTNAME_PATTERN = /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;

interface ChannelRead<T> {
  config: T | null;
  /** Variables that are missing or invalid (names only, never values). */
  problems: string[];
  /** True if at least one variable of the channel was set. */
  attempted: boolean;
}

function readGhlApi(): ChannelRead<GhlApiConfig> {
  const token = env("GHL_PRIVATE_TOKEN");
  const locationId = env("GHL_LOCATION_ID");
  const pipelineId = env("GHL_PIPELINE_ID");
  const pipelineStageId = env("GHL_PIPELINE_STAGE_ID");
  const attempted = !!(token || locationId || pipelineId || pipelineStageId);
  if (!token) return { config: null, problems: attempted ? ["GHL_PRIVATE_TOKEN"] : [], attempted };

  const problems: string[] = [];
  if (/\s/.test(token) || token.length < 10 || token.length > 4096) {
    problems.push("GHL_PRIVATE_TOKEN (invalid format: paste only the token, without 'Bearer')");
  }
  const ids = { GHL_LOCATION_ID: locationId, GHL_PIPELINE_ID: pipelineId, GHL_PIPELINE_STAGE_ID: pipelineStageId };
  for (const [name, value] of Object.entries(ids)) {
    if (!value) problems.push(name);
    else if (!GHL_ID_PATTERN.test(value)) problems.push(`${name} (invalid format)`);
  }
  if (problems.length > 0 || !locationId || !pipelineId || !pipelineStageId) {
    return { config: null, problems, attempted };
  }
  return { config: { token, locationId, pipelineId, pipelineStageId }, problems, attempted };
}

function readWebhookUrl(strict: boolean): ChannelRead<string> {
  const raw = env("GHL_WEBHOOK_URL");
  if (!raw) return { config: null, problems: [], attempted: false };
  try {
    const url = new URL(raw);
    const localHttp =
      !strict && url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost");
    if (url.protocol !== "https:" && !localHttp) {
      return { config: null, problems: ["GHL_WEBHOOK_URL (must be https)"], attempted: true };
    }
    if (url.username || url.password) {
      return { config: null, problems: ["GHL_WEBHOOK_URL (credentials in URL)"], attempted: true };
    }
    return { config: url.toString(), problems: [], attempted: true };
  } catch {
    return { config: null, problems: ["GHL_WEBHOOK_URL (invalid URL)"], attempted: true };
  }
}

function readSmtp(strict: boolean): ChannelRead<SmtpConfig> {
  const host = env("SMTP_HOST");
  const portRaw = env("SMTP_PORT");
  const secureRaw = env("SMTP_SECURE");
  const user = env("SMTP_USER");
  const pass = env("SMTP_PASS");
  const from = env("QUOTE_FALLBACK_FROM");
  const toRaw = env("QUOTE_TO_EMAIL");
  const attempted = !!(host || user || pass || from);
  if (!attempted) return { config: null, problems: [], attempted };

  const problems: string[] = [];
  if (!host) problems.push("SMTP_HOST");
  else if (!HOSTNAME_PATTERN.test(host)) problems.push("SMTP_HOST (invalid hostname)");

  let secure: boolean | null = null;
  if (secureRaw === "true") secure = true;
  else if (secureRaw === "false") secure = false;
  else if (secureRaw) problems.push("SMTP_SECURE (use true or false)");

  let port = secure === false ? 587 : 465;
  if (portRaw) {
    const parsed = Number(portRaw);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) problems.push("SMTP_PORT (invalid)");
    else port = parsed;
  }
  secure ??= port === 465;

  if (!user !== !pass) problems.push(user ? "SMTP_PASS" : "SMTP_USER");

  if (!from) problems.push("QUOTE_FALLBACK_FROM");
  else if (!SENDER_PATTERN.test(from)) problems.push("QUOTE_FALLBACK_FROM (invalid format)");

  const to = (toRaw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (to.length === 0) problems.push("QUOTE_TO_EMAIL");
  else if (to.length > 10 || !to.every((addr) => ADDRESS_PATTERN.test(addr))) {
    problems.push("QUOTE_TO_EMAIL (invalid format)");
  }

  if (problems.length > 0 || !host || !from) return { config: null, problems, attempted };
  return {
    config: {
      host,
      port,
      secure,
      // Credentials never travel in clear on a deployed server.
      requireTls: !secure && strict,
      auth: user && pass ? { user, pass } : null,
      from,
      to,
    },
    problems,
    attempted,
  };
}

function readTurnstileSecret(strict: boolean): { secret: string | null; test: boolean; problem: string | null } {
  const configured = env("TURNSTILE_SECRET_KEY");
  if (configured) {
    if (strict && isTurnstileTestSecret(configured)) {
      return { secret: null, test: true, problem: "TURNSTILE_SECRET_KEY (Cloudflare test key in a deployed environment)" };
    }
    return { secret: configured, test: isTurnstileTestSecret(configured), problem: null };
  }
  if (strict) return { secret: null, test: false, problem: "TURNSTILE_SECRET_KEY" };
  return { secret: TURNSTILE_TEST_SECRET_KEY, test: true, problem: null };
}

export type ConfigResult =
  | { ok: true; config: QuoteConfig; warnings: string[] }
  | { ok: false; missing: string[] };

/**
 * Resolves the configuration for the current request.
 *
 * Strict mode (fail CLOSED, 503) requires:
 *  - at least one delivery channel (GHL API, GHL webhook or SMTP backup):
 *    without one the lead would be lost;
 *  - a real Turnstile secret: with the always-pass test secret the endpoint
 *    would be an open door for bots into the CRM.
 * Logged as errors in strict mode, request continues:
 *  - a partially configured channel (it is skipped);
 *  - no SMTP backup (a GHL outage would lose leads);
 *  - Upstash missing (per-instance rate limit / de-duplication only).
 */
export function resolveQuoteConfig(): ConfigResult {
  // Undeclared / contradictory environment on a production server: refuse
  // (503) instead of simulating or verifying Turnstile against localhost.
  const envProblem = deploymentEnvProblem();
  if (envProblem) return { ok: false, missing: [envProblem] };

  const strict = isStrictEnvironment();
  const ghl = readGhlApi();
  const webhook = readWebhookUrl(strict);
  const smtp = readSmtp(strict);
  const turnstile = readTurnstileSecret(strict);
  const warnings: string[] = [];
  const anyChannel = !!(ghl.config || webhook.config || smtp.config);

  if (strict && (!anyChannel || !turnstile.secret)) {
    const missing: string[] = [];
    if (!anyChannel) {
      missing.push(
        ...ghl.problems,
        ...webhook.problems,
        ...smtp.problems,
        "no delivery channel (GHL_PRIVATE_TOKEN + ids, GHL_WEBHOOK_URL or SMTP_*)",
      );
    }
    if (turnstile.problem) missing.push(turnstile.problem);
    return { ok: false, missing };
  }
  if (!turnstile.secret) {
    // Unreachable outside strict mode; keeps the type narrow.
    return { ok: false, missing: [turnstile.problem ?? "TURNSTILE_SECRET_KEY"] };
  }

  if (ghl.problems.length > 0) warnings.push(`GHL API disabled (check: ${ghl.problems.join(", ")})`);
  if (webhook.problems.length > 0) warnings.push(`GHL webhook disabled (check: ${webhook.problems.join(", ")})`);
  if (smtp.problems.length > 0) warnings.push(`SMTP backup disabled (check: ${smtp.problems.join(", ")})`);
  if (turnstile.test) warnings.push("Turnstile using a Cloudflare TEST secret (not for deployed environments)");
  if (strict) {
    if (!ghl.config && !webhook.config) {
      warnings.push("GoHighLevel not configured: leads only reach the backup email");
    }
    if (!smtp.config) warnings.push("SMTP backup not configured: a GoHighLevel outage would lose leads");
  } else if (!anyChannel) {
    warnings.push("no delivery channel configured: SIMULATED delivery (console only)");
  }
  if (!isUpstashConfigured()) {
    warnings.push(
      strict
        ? "UPSTASH_REDIS_REST_URL/TOKEN missing in a deployed environment: rate limit and de-duplication are per-instance only"
        : "rate limit and de-duplication in memory (no Upstash)",
    );
  }

  return {
    ok: true,
    config: {
      strict,
      ghlApi: ghl.config,
      ghlWebhookUrl: webhook.config,
      fallbackEmail: smtp.config,
      turnstileSecret: turnstile.secret,
      turnstileTestMode: turnstile.test,
    },
    warnings,
  };
}
