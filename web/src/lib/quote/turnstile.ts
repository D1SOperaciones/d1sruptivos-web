/**
 * Cloudflare Turnstile server-side verification (siteverify). SERVER ONLY.
 * Docs: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 */
import { QUOTE_TURNSTILE_ACTION } from "@/lib/quote-schema";
import { readJsonWithLimit } from "./http";

/** Widget `action`; the server rejects tokens issued for another action. */
export const TURNSTILE_ACTION = QUOTE_TURNSTILE_ACTION;

/**
 * Official Cloudflare TEST keys (public, documented by Cloudflare:
 * https://developers.cloudflare.com/turnstile/troubleshooting/testing/).
 * Used ONLY outside deployed environments (APP_ENV) when no real keys are configured.
 * Sitekey "always passes (visible)" / secret "always passes".
 */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";
export const TURNSTILE_TEST_SECRET_KEY = "1x0000000000000000000000000000000AA";

const TEST_SECRET_PATTERN = /^[123]x0{31}AA$/;
const TEST_SITE_KEY_PATTERN = /^[123]x0{20}(AA|AB|BB|FF)$/;

export function isTurnstileTestSecret(secret: string): boolean {
  return TEST_SECRET_PATTERN.test(secret);
}

export function isTurnstileTestSiteKey(siteKey: string): boolean {
  return TEST_SITE_KEY_PATTERN.test(siteKey);
}

/**
 * Site key for the widget, resolved on the server (the /cotizar page is
 * static, so this runs at build time). Returns `null` in a deployed env
 * when the real key is missing or a test key slipped in: the form then says
 * verification is unavailable instead of silently using a test key.
 */
export function resolveTurnstileSiteKey(strict: boolean): string | null {
  const configured = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  if (strict) {
    if (!configured || isTurnstileTestSiteKey(configured)) {
      console.error(
        "[quote] NEXT_PUBLIC_TURNSTILE_SITE_KEY is missing or is a Cloudflare test key in production; the quote form cannot be submitted.",
      );
      return null;
    }
    return configured;
  }
  return configured || TURNSTILE_TEST_SITE_KEY;
}

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 5000;
/** A siteverify answer is a few hundred bytes. */
const MAX_RESPONSE_BYTES = 16 * 1024;

export type TurnstileResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "unavailable"; codes: string[] };

export interface SiteverifyResponse {
  success?: boolean;
  "error-codes"?: string[];
  action?: string;
  hostname?: string;
}

export interface TurnstileExpectations {
  /**
   * Required `action`. `null` skips the check: ONLY for Cloudflare's test
   * secret, whose responses carry no `action`. With a real secret every token
   * has an action (empty string if the widget set none), so an absent or
   * different action means the token was minted by another widget or page.
   */
  action: string | null;
  /**
   * Hostnames the widget may have been solved on. `null` skips the check
   * (outside production, where previews have per-deployment hostnames).
   */
  hostnames: readonly string[] | null;
}

/** Pure check of a siteverify response (exported for tests). */
export function evaluateSiteverify(
  data: SiteverifyResponse,
  expected: TurnstileExpectations,
): TurnstileResult {
  const codes = Array.isArray(data["error-codes"]) ? data["error-codes"].slice(0, 5) : [];
  if (data.success !== true) {
    // internal-error is Cloudflare-side; anything else is a bad/expired/reused token.
    return { ok: false, reason: codes.includes("internal-error") ? "unavailable" : "invalid", codes };
  }
  if (expected.action !== null && data.action !== expected.action) {
    return { ok: false, reason: "invalid", codes: ["action-mismatch"] };
  }
  if (expected.hostnames !== null) {
    const hostname = typeof data.hostname === "string" ? data.hostname.toLowerCase() : "";
    if (!expected.hostnames.includes(hostname)) {
      return { ok: false, reason: "invalid", codes: ["hostname-mismatch"] };
    }
  }
  return { ok: true };
}

/**
 * Hostnames accepted in production: the canonical host plus its apex/www
 * twin (the apex redirects to www in Vercel, but the widget could load on
 * either one while DNS changes propagate).
 */
export function allowedTurnstileHostnames(siteUrl: string): string[] {
  const host = new URL(siteUrl).hostname.toLowerCase();
  const twin = host.startsWith("www.") ? host.slice(4) : `www.${host}`;
  return [host, twin];
}

export async function verifyTurnstile(
  secret: string,
  token: string,
  remoteIp: string | null,
  expected: TurnstileExpectations,
): Promise<TurnstileResult> {
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp && remoteIp !== "unknown") body.set("remoteip", remoteIp);

  let data: SiteverifyResponse;
  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
      // The secret travels in the body: never follow a redirect elsewhere.
      redirect: "error",
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return { ok: false, reason: "unavailable", codes: [`http_${res.status}`] };
    }
    const json = await readJsonWithLimit(res, MAX_RESPONSE_BYTES);
    if (!json || typeof json !== "object") return { ok: false, reason: "unavailable", codes: ["bad_response"] };
    data = json as SiteverifyResponse;
  } catch {
    return { ok: false, reason: "unavailable", codes: ["network_error"] };
  }
  return evaluateSiteverify(data, expected);
}
