/**
 * Meta Conversions API (CAPI): server-side `Lead` for POST /api/quote.
 * SERVER ONLY: reads the CAPI access token from `process.env`.
 *
 * Contract with the browser Pixel (docs/meta-pixel-capi.md):
 *  - same `event_name` ("Lead") and `event_id` = the quote `idempotencyKey`
 *    (the Pixel uses it as `eventID`), so Meta deduplicates both;
 *  - `action_source: "website"`, `event_source_url: ${SITE_URL}/cotizar`;
 *  - `user_data`: IP, User-Agent, and the `_fbp` / `_fbc` cookies if present.
 *
 * Gates (nothing is sent unless ALL hold):
 *  1. the lead was really delivered (GHL API, GHL webhook or backup email) and the request
 *     claimed its idempotency key (never on duplicate / replay responses);
 *  2. the visitor granted MARKETING consent (`d1s_consent` cookie, `m1`);
 *  3. `META_CAPI_ACCESS_TOKEN` and a valid `NEXT_PUBLIC_META_PIXEL_ID` exist.
 *
 * Personal data: by default NO email / phone is sent. Hashed `em` / `ph`
 * (SHA-256, normalized per Meta) are only added when
 * `META_CAPI_SEND_HASHED_PII=true`, which REQUIRES LEGAL APPROVAL (the
 * privacy notice must cover it).
 *
 * Never blocks or fails the visitor response: the route runs the returned
 * task inside `after()`, the task has a short timeout and swallows errors
 * (logged with the redacted `[quote]` format, never with the token).
 */
import { createHash } from "node:crypto";
import { CONSENT_COOKIE_NAME, hasMarketingConsent } from "@/lib/consent/consent";
import type { QuoteRequest } from "@/lib/quote-schema";
import { readJsonWithLimit } from "./http";
import type { ClaimResult } from "./idempotency";
import { describeError, logQuote } from "./log";

/**
 * Graph API version (latest stable per Meta's changelog when written:
 * v26.0, released 2026-07-29). Bump deliberately, after reading the
 * changelog: https://developers.facebook.com/docs/graph-api/changelog
 */
export const META_GRAPH_API_VERSION = "v26.0";
/** Fixed host. Not configurable by env (tests inject a base URL by parameter). */
export const META_GRAPH_API_BASE_URL = "https://graph.facebook.com";
export const META_CAPI_TIMEOUT_MS = 3000;

const PIXEL_ID_PATTERN = /^\d{8,20}$/;
const TEST_EVENT_CODE_PATTERN = /^TEST[A-Za-z0-9]{1,40}$/;
/** `_fbp` = fb.<subdomainIndex>.<creationTime>.<random>; `_fbc` = ...<fbclid>. */
const FB_COOKIE_PATTERN = /^fb\.\d\.\d{1,16}\.[\x21-\x7e]{1,500}$/;
const MAX_USER_AGENT_LENGTH = 512;
/** Default country code for 10-digit numbers typed without one (Mexico). */
const DEFAULT_PHONE_COUNTRY_CODE = "52";

export interface MetaCapiConfig {
  pixelId: string;
  accessToken: string;
  /** Test Events code: events go ONLY to the Test Events tab (not counted). */
  testEventCode: string | null;
  /** Hashed email / phone. Off unless legal approval (see header). */
  sendHashedPii: boolean;
}

export type MetaCapiConfigResult =
  | { ok: true; config: MetaCapiConfig }
  | { ok: false; reason: "missing_token" | "missing_pixel_id" | "invalid_pixel_id" };

type Env = Record<string, string | undefined>;

function read(env: Env, name: string): string | null {
  const value = env[name]?.trim();
  return value ? value : null;
}

export function readMetaCapiConfig(env: Env = process.env): MetaCapiConfigResult {
  const accessToken = read(env, "META_CAPI_ACCESS_TOKEN");
  if (!accessToken) return { ok: false, reason: "missing_token" };
  const pixelId = read(env, "NEXT_PUBLIC_META_PIXEL_ID");
  if (!pixelId) return { ok: false, reason: "missing_pixel_id" };
  if (!PIXEL_ID_PATTERN.test(pixelId)) return { ok: false, reason: "invalid_pixel_id" };
  const testCode = read(env, "META_TEST_EVENT_CODE");
  return {
    ok: true,
    config: {
      pixelId,
      accessToken,
      testEventCode: testCode && TEST_EVENT_CODE_PATTERN.test(testCode) ? testCode : null,
      sendHashedPii: read(env, "META_CAPI_SEND_HASHED_PII") === "true",
    },
  };
}

/* ------------------------------------------------------------------------ */
/* Payload                                                                   */
/* ------------------------------------------------------------------------ */

export interface MetaLeadInput {
  eventId: string;
  eventTime: Date;
  eventSourceUrl: string;
  ip: string | null;
  userAgent: string | null;
  fbp: string | null;
  fbc: string | null;
  /** Only used when `sendHashedPii` is on. */
  email: string;
  phone: string;
}

export interface MetaUserData {
  client_ip_address?: string;
  client_user_agent?: string;
  fbp?: string;
  fbc?: string;
  em?: string[];
  ph?: string[];
}

export interface MetaLeadEvent {
  event_name: "Lead";
  event_time: number;
  event_id: string;
  action_source: "website";
  event_source_url: string;
  user_data: MetaUserData;
}

export interface MetaEventsRequestBody {
  data: MetaLeadEvent[];
  test_event_code?: string;
  access_token: string;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Meta: trim + lowercase. */
export function normalizeEmailForMeta(email: string): string | null {
  const value = email.trim().toLowerCase();
  return value.includes("@") ? value : null;
}

/**
 * Meta: digits only, no leading zeros, WITH country code. Ten-digit numbers
 * (the usual Mexican format typed without "+52") get the default country.
 */
export function normalizePhoneForMeta(phone: string): string | null {
  const digits = phone.replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length === 10) return DEFAULT_PHONE_COUNTRY_CODE + digits;
  return digits.length >= 11 && digits.length <= 15 ? digits : null;
}

function cookieValue(value: string | null): string | null {
  return value && FB_COOKIE_PATTERN.test(value) ? value : null;
}

function isUsableIp(ip: string | null): ip is string {
  return !!ip && ip !== "unknown" && /^[0-9a-fA-F:.]{2,64}$/.test(ip);
}

export function buildMetaLeadEvent(input: MetaLeadInput, options: { sendHashedPii: boolean }): MetaLeadEvent {
  const userData: MetaUserData = {};
  if (isUsableIp(input.ip)) userData.client_ip_address = input.ip;
  const ua = input.userAgent?.trim();
  if (ua) userData.client_user_agent = ua.slice(0, MAX_USER_AGENT_LENGTH);
  const fbp = cookieValue(input.fbp);
  if (fbp) userData.fbp = fbp;
  const fbc = cookieValue(input.fbc);
  if (fbc) userData.fbc = fbc;

  if (options.sendHashedPii) {
    // REQUIRES LEGAL APPROVAL (META_CAPI_SEND_HASHED_PII). Off by default.
    const email = normalizeEmailForMeta(input.email);
    if (email) userData.em = [sha256Hex(email)];
    const phone = normalizePhoneForMeta(input.phone);
    if (phone) userData.ph = [sha256Hex(phone)];
  }

  return {
    event_name: "Lead",
    event_time: Math.floor(input.eventTime.getTime() / 1000),
    event_id: input.eventId,
    action_source: "website",
    event_source_url: input.eventSourceUrl,
    user_data: userData,
  };
}

export function buildMetaRequestBody(config: MetaCapiConfig, event: MetaLeadEvent): MetaEventsRequestBody {
  const body: MetaEventsRequestBody = { data: [event], access_token: config.accessToken };
  if (config.testEventCode) body.test_event_code = config.testEventCode;
  return body;
}

/* ------------------------------------------------------------------------ */
/* Transport                                                                 */
/* ------------------------------------------------------------------------ */

/** Test-only overrides, passed by parameter (never read from env). */
export interface MetaTransportOptions {
  baseUrl?: string;
  timeoutMs?: number;
}

function graphErrorSummary(json: unknown): string {
  if (typeof json !== "object" || json === null || !("error" in json)) return "";
  const error = (json as { error: unknown }).error;
  if (typeof error !== "object" || error === null) return "";
  const { code, error_subcode: subcode, type } = error as Record<string, unknown>;
  // Only numeric codes and the error type: the message may echo input.
  const parts = [
    typeof type === "string" ? type.replace(/[^\w]/g, "").slice(0, 40) : null,
    typeof code === "number" ? `code ${code}` : null,
    typeof subcode === "number" ? `subcode ${subcode}` : null,
  ].filter(Boolean);
  return parts.length ? ` (${parts.join(", ")})` : "";
}

/**
 * POSTs the event to `/<version>/<pixelId>/events`. The token travels in the
 * JSON body (not in the URL, which proxies and logs may keep). Throws on
 * timeout, network error or non-2xx; the caller logs it.
 */
export async function sendMetaEvents(
  config: MetaCapiConfig,
  body: MetaEventsRequestBody,
  transport: MetaTransportOptions = {},
): Promise<void> {
  const base = transport.baseUrl ?? META_GRAPH_API_BASE_URL;
  const url = `${base}/${META_GRAPH_API_VERSION}/${config.pixelId}/events`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(transport.timeoutMs ?? META_CAPI_TIMEOUT_MS),
    cache: "no-store",
    redirect: "error",
  });
  if (!res.ok) {
    let summary = "";
    try {
      summary = graphErrorSummary(await readJsonWithLimit(res, 16 * 1024));
    } catch {
      // Non-JSON body: status only.
    }
    throw new Error(`Meta CAPI responded ${res.status}${summary}`);
  }
  await res.body?.cancel();
}

/* ------------------------------------------------------------------------ */
/* Route integration                                                         */
/* ------------------------------------------------------------------------ */

/** Minimal request surface (NextRequest satisfies it). */
export interface MetaRequestLike {
  headers: Headers;
  cookies: { get(name: string): { value: string } | undefined };
}

export interface PrepareMetaLeadArgs {
  request: MetaRequestLike;
  quote: Pick<QuoteRequest, "idempotencyKey" | "email" | "phone">;
  /** Result of `claimSubmission` for this request. */
  claim: ClaimResult;
  /** True only if a real channel (GHL API, webhook or backup email) took the lead. */
  delivered: boolean;
  /** Same IP as the rate limit (`getClientIp`). */
  ip: string;
  submittedAt: Date;
  eventSourceUrl: string;
  /** Deployed environment: missing configuration is logged as an error. */
  strict: boolean;
  env?: Env;
  transport?: MetaTransportOptions;
}

export type MetaSkipReason =
  | "not_claimed"
  | "not_delivered"
  | "no_marketing_consent"
  | Extract<MetaCapiConfigResult, { ok: false }>["reason"];

export type MetaLeadPlan =
  | { send: true; event: MetaLeadEvent; run: () => Promise<void> }
  | { send: false; reason: MetaSkipReason };

/**
 * Decides whether this request sends a CAPI `Lead` and, if so, returns the
 * task to schedule with `after()`. Request data (cookies, headers) is read
 * here, synchronously, before the response is sent. `run()` never throws.
 */
export function prepareMetaLead(args: PrepareMetaLeadArgs): MetaLeadPlan {
  const key = args.quote.idempotencyKey;
  if (args.claim !== "claimed") return { send: false, reason: "not_claimed" };
  if (!args.delivered) return { send: false, reason: "not_delivered" };
  if (!hasMarketingConsent(args.request.cookies.get(CONSENT_COOKIE_NAME)?.value)) {
    return { send: false, reason: "no_marketing_consent" };
  }

  const resolved = readMetaCapiConfig(args.env);
  if (!resolved.ok) {
    logQuote(args.strict ? "error" : "info", "meta capi skipped: not configured", {
      key,
      reason: resolved.reason,
    });
    return { send: false, reason: resolved.reason };
  }
  const { config } = resolved;
  if (args.strict && config.testEventCode) {
    logQuote("warn", "meta capi: META_TEST_EVENT_CODE set in production, events are NOT counted", { key });
  }

  const event = buildMetaLeadEvent(
    {
      eventId: key,
      eventTime: args.submittedAt,
      eventSourceUrl: args.eventSourceUrl,
      ip: args.ip,
      userAgent: args.request.headers.get("user-agent"),
      fbp: args.request.cookies.get("_fbp")?.value ?? null,
      fbc: args.request.cookies.get("_fbc")?.value ?? null,
      email: args.quote.email,
      phone: args.quote.phone,
    },
    { sendHashedPii: config.sendHashedPii },
  );
  const body = buildMetaRequestBody(config, event);
  const transport = args.transport;

  return {
    send: true,
    event,
    run: async () => {
      try {
        await sendMetaEvents(config, body, transport);
        logQuote("info", "meta capi lead sent", {
          key,
          test: config.testEventCode !== null,
          fbp: event.user_data.fbp !== undefined,
          fbc: event.user_data.fbc !== undefined,
          hashedPii: config.sendHashedPii,
        });
      } catch (error) {
        logQuote("error", "meta capi failed", { key, error: describeError(error) });
      }
    },
  };
}
