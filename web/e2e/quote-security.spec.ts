import { createServer, type AddressInfo, type Socket } from "node:net";
import { expect, test } from "@playwright/test";
import { Redis } from "@upstash/redis";
import { REDIS_REQUEST_LIMITS, REDIS_TIMEOUT_MS } from "../src/lib/quote/redis";
import {
  allowedTurnstileHostnames,
  evaluateSiteverify,
} from "../src/lib/quote/turnstile";
import { resolveQuoteConfig } from "../src/lib/quote/config";
import { maxDuration as quoteRouteMaxDuration } from "../src/app/api/quote/route";

/**
 * Unit tests (no browser, no server) for the security fixes of the
 * /api/quote review. They import the server modules directly. Only the
 * "desktop" project runs them: they do not depend on the viewport.
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "unit tests run once (desktop project)");
});

test.describe("Turnstile siteverify evaluation", () => {
  const prod = { action: "quote", hostnames: allowedTurnstileHostnames("https://www.d1sruptivos.com") };

  test("accepts a token for the expected action and hostname", () => {
    expect(evaluateSiteverify({ success: true, action: "quote", hostname: "www.d1sruptivos.com" }, prod)).toEqual({
      ok: true,
    });
    expect(evaluateSiteverify({ success: true, action: "quote", hostname: "d1sruptivos.com" }, prod)).toEqual({
      ok: true,
    });
  });

  test("rejects a real token with an empty or missing action", () => {
    for (const action of ["", undefined]) {
      const res = evaluateSiteverify({ success: true, action, hostname: "www.d1sruptivos.com" }, prod);
      expect(res).toEqual({ ok: false, reason: "invalid", codes: ["action-mismatch"] });
    }
  });

  test("rejects a token for another action", () => {
    const res = evaluateSiteverify({ success: true, action: "login", hostname: "www.d1sruptivos.com" }, prod);
    expect(res.ok).toBe(false);
  });

  test("rejects a token solved on another hostname in production", () => {
    for (const hostname of ["localhost", "evil.example", "d1sruptivos.com.evil.example", undefined]) {
      const res = evaluateSiteverify({ success: true, action: "quote", hostname }, prod);
      expect(res).toEqual({ ok: false, reason: "invalid", codes: ["hostname-mismatch"] });
    }
  });

  test("test secret responses (no action, example.com) pass only when checks are disabled", () => {
    const testResponse = { success: true, hostname: "example.com" };
    expect(evaluateSiteverify(testResponse, { action: null, hostnames: null })).toEqual({ ok: true });
    expect(evaluateSiteverify(testResponse, { action: "quote", hostnames: null }).ok).toBe(false);
  });

  test("failed verification keeps the invalid / unavailable distinction", () => {
    expect(evaluateSiteverify({ success: false, "error-codes": ["timeout-or-duplicate"] }, prod)).toEqual({
      ok: false,
      reason: "invalid",
      codes: ["timeout-or-duplicate"],
    });
    expect(evaluateSiteverify({ success: false, "error-codes": ["internal-error"] }, prod).ok).toBe(false);
    expect(evaluateSiteverify({}, prod).ok).toBe(false);
  });

  test("allowed hostnames include the apex/www twin", () => {
    expect(allowedTurnstileHostnames("https://www.d1sruptivos.com")).toEqual(["www.d1sruptivos.com", "d1sruptivos.com"]);
    expect(allowedTurnstileHostnames("https://d1sruptivos.com")).toEqual(["d1sruptivos.com", "www.d1sruptivos.com"]);
  });
});

test.describe("quote config: channels and strict mode (APP_ENV)", () => {
  const KEYS = [
    "APP_ENV",
    "NEXT_PUBLIC_APP_ENV",
    "VERCEL_ENV",
    "GHL_PRIVATE_TOKEN",
    "GHL_LOCATION_ID",
    "GHL_PIPELINE_ID",
    "GHL_PIPELINE_STAGE_ID",
    "GHL_WEBHOOK_URL",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_SECURE",
    "SMTP_USER",
    "SMTP_PASS",
    "QUOTE_FALLBACK_FROM",
    "QUOTE_TO_EMAIL",
    "TURNSTILE_SECRET_KEY",
  ] as const;
  let saved: Partial<Record<(typeof KEYS)[number], string | undefined>> = {};

  test.beforeEach(() => {
    saved = {};
    for (const key of KEYS) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
  });
  test.afterEach(() => {
    for (const key of KEYS) {
      const value = saved[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const REAL_SECRET = "dummy-non-test-secret-for-unit-test";

  function withGhlApi(): void {
    process.env.GHL_PRIVATE_TOKEN = "pit-0123456789abcdef";
    process.env.GHL_LOCATION_ID = "ve9EPM428h8vShlRW1KT";
    process.env.GHL_PIPELINE_ID = "VDm7RPYC2GLUvdpKmBfC";
    process.env.GHL_PIPELINE_STAGE_ID = "7915dedc-8f18-44d5-8bc3-77c04e994a10";
  }
  function withSmtp(): void {
    process.env.SMTP_HOST = "smtp.gmail.com";
    process.env.SMTP_USER = "avisos@example.com";
    process.env.SMTP_PASS = "app-password";
    process.env.QUOTE_FALLBACK_FROM = "D1S <avisos@example.com>";
    process.env.QUOTE_TO_EMAIL = "equipo@example.com";
  }

  test("deployed (production or staging) without any channel refuses (503)", () => {
    for (const appEnv of ["production", "staging"]) {
      process.env.APP_ENV = appEnv;
      process.env.TURNSTILE_SECRET_KEY = REAL_SECRET;
      const res = resolveQuoteConfig();
      expect(res.ok, appEnv).toBe(false);
    }
  });

  test("deployed with a channel but no real Turnstile secret refuses (no open door into the CRM)", () => {
    process.env.APP_ENV = "staging";
    withGhlApi();
    expect(resolveQuoteConfig().ok).toBe(false);
    process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
    expect(resolveQuoteConfig().ok).toBe(false);
  });

  test("Vercel Preview still maps to staging (strict) when APP_ENV is not set", () => {
    process.env.VERCEL_ENV = "preview";
    process.env.GHL_WEBHOOK_URL = "https://services.example.com/hook";
    process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
    expect(resolveQuoteConfig().ok).toBe(false);
  });

  test("production with the GHL API and a real secret works; missing SMTP backup is reported", () => {
    process.env.APP_ENV = "production";
    withGhlApi();
    process.env.TURNSTILE_SECRET_KEY = REAL_SECRET;
    const res = resolveQuoteConfig();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.config.strict).toBe(true);
    expect(res.config.ghlApi?.locationId).toBe("ve9EPM428h8vShlRW1KT");
    expect(res.warnings.join(" ")).toContain("SMTP backup not configured");
  });

  test("production with only the SMTP backup works and says GHL is not configured", () => {
    process.env.APP_ENV = "production";
    withSmtp();
    process.env.TURNSTILE_SECRET_KEY = REAL_SECRET;
    const res = resolveQuoteConfig();
    expect(res.ok && res.warnings.join(" ")).toContain("GoHighLevel not configured");
    // Port 465 + implicit TLS by default; STARTTLS required on 587 when deployed.
    expect(res.ok && res.config.fallbackEmail).toMatchObject({ port: 465, secure: true, requireTls: false });
    process.env.SMTP_PORT = "587";
    const starttls = resolveQuoteConfig();
    expect(starttls.ok && starttls.config.fallbackEmail).toMatchObject({ port: 587, secure: false, requireTls: true });
  });

  test("a partially configured channel is skipped and reported by variable NAME only", () => {
    process.env.APP_ENV = "production";
    process.env.TURNSTILE_SECRET_KEY = REAL_SECRET;
    process.env.GHL_PRIVATE_TOKEN = "Bearer pit-0123456789abcdef";
    process.env.GHL_WEBHOOK_URL = "https://services.example.com/hook";
    const res = resolveQuoteConfig();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.config.ghlApi).toBeNull();
    expect(res.config.ghlWebhookUrl).toBe("https://services.example.com/hook");
    const text = res.warnings.join(" ");
    expect(text).toContain("GHL_PRIVATE_TOKEN (invalid format");
    expect(text).toContain("GHL_LOCATION_ID");
    expect(text).not.toContain("pit-0123456789abcdef");
  });

  test("webhook must be https when deployed; plain http only to localhost in dev", () => {
    process.env.GHL_WEBHOOK_URL = "http://127.0.0.1:9999/hook";
    const dev = resolveQuoteConfig();
    expect(dev.ok && dev.config.ghlWebhookUrl).toBe("http://127.0.0.1:9999/hook");
    process.env.GHL_WEBHOOK_URL = "http://hooks.example.com/x";
    const devRemote = resolveQuoteConfig();
    expect(devRemote.ok && devRemote.config.ghlWebhookUrl).toBeNull();

    process.env.APP_ENV = "production";
    process.env.TURNSTILE_SECRET_KEY = REAL_SECRET;
    process.env.GHL_WEBHOOK_URL = "http://127.0.0.1:9999/hook";
    expect(resolveQuoteConfig().ok).toBe(false);
  });

  test("local dev without providers keeps the simulated fallback with the test secret", () => {
    const res = resolveQuoteConfig();
    expect(res.ok && res.config.turnstileTestMode).toBe(true);
    expect(res.ok && res.warnings.join(" ")).toContain("SIMULATED");
  });

  test("local dev may combine a real channel with the test secret", () => {
    withSmtp();
    const res = resolveQuoteConfig();
    expect(res.ok && res.config.turnstileTestMode).toBe(true);
    expect(res.ok && res.config.fallbackEmail?.requireTls).toBe(false);
  });
});

test.describe("outbound call limits", () => {
  test("a hung Upstash endpoint fails fast instead of holding the function", async () => {
    const sockets = new Set<Socket>();
    const server = createServer((socket) => {
      sockets.add(socket); // accept and never answer
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      const redis = new Redis({ url: `http://127.0.0.1:${port}`, token: "test", ...REDIS_REQUEST_LIMITS });
      const started = Date.now();
      await expect(redis.get("d1s:test")).rejects.toThrow();
      expect(Date.now() - started).toBeLessThan(REDIS_TIMEOUT_MS + 1500);
    } finally {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test("the quote route declares a bounded maxDuration", () => {
    expect(quoteRouteMaxDuration).toBeGreaterThan(0);
    expect(quoteRouteMaxDuration).toBeLessThanOrEqual(60);
  });
});
