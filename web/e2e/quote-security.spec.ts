import { randomUUID } from "node:crypto";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { expect, test } from "@playwright/test";
import { Redis } from "@upstash/redis";
import { REDIS_REQUEST_LIMITS, REDIS_TIMEOUT_MS } from "../src/lib/quote/redis";
import {
  allowedTurnstileHostnames,
  evaluateSiteverify,
} from "../src/lib/quote/turnstile";
import { resolveQuoteConfig } from "../src/lib/quote/config";
import { CONFIRMATION_MAX, allowConfirmation } from "../src/lib/quote/confirmation-limit";
import { firstNameOf } from "../src/lib/quote/email";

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

test.describe("quote config: Turnstile test secret on Vercel deployments", () => {
  const KEYS = [
    "VERCEL_ENV",
    "RESEND_API_KEY",
    "QUOTE_FROM_EMAIL",
    "QUOTE_TO_EMAIL",
    "GHL_WEBHOOK_URL",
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

  function withEmail(): void {
    process.env.RESEND_API_KEY = "dummy-resend-key";
    process.env.QUOTE_FROM_EMAIL = "D1S <hola@send.example.com>";
    process.env.QUOTE_TO_EMAIL = "equipo@example.com";
  }

  test("Preview with real email and no Turnstile secret refuses (no public relay)", () => {
    process.env.VERCEL_ENV = "preview";
    withEmail();
    const res = resolveQuoteConfig();
    expect(res.ok).toBe(false);
  });

  test("Preview with a real CRM URL and the test secret refuses", () => {
    process.env.VERCEL_ENV = "preview";
    process.env.GHL_WEBHOOK_URL = "https://services.example.com/hook";
    process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
    expect(resolveQuoteConfig().ok).toBe(false);
  });

  test("Preview without providers keeps the simulated fallback", () => {
    process.env.VERCEL_ENV = "preview";
    const res = resolveQuoteConfig();
    expect(res.ok).toBe(true);
  });

  test("Preview with real providers and a real secret works", () => {
    process.env.VERCEL_ENV = "preview";
    withEmail();
    process.env.TURNSTILE_SECRET_KEY = "dummy-non-test-secret-for-unit-test";
    const res = resolveQuoteConfig();
    expect(res.ok).toBe(true);
  });

  test("local dev (no VERCEL_ENV) may combine real email with the test secret", () => {
    withEmail();
    const res = resolveQuoteConfig();
    expect(res.ok && res.config.turnstileTestMode).toBe(true);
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

  test("the quote route declares a bounded maxDuration", async () => {
    const route = await import("../src/app/api/quote/route");
    expect(route.maxDuration).toBeGreaterThan(0);
    expect(route.maxDuration).toBeLessThanOrEqual(60);
  });
});

test.describe("confirmation per-recipient limit (anti email-bombing)", () => {
  test("allows CONFIRMATION_MAX per address, case-insensitive, then blocks", async () => {
    const victim = `victim-${randomUUID()}@example.com`;
    for (let i = 0; i < CONFIRMATION_MAX; i++) {
      expect(await allowConfirmation(i % 2 ? victim.toUpperCase() : victim)).toBe(true);
    }
    expect(await allowConfirmation(victim)).toBe(false);
    expect(await allowConfirmation(` ${victim.toUpperCase()} `)).toBe(false);
    // Another recipient is unaffected.
    expect(await allowConfirmation(`other-${randomUUID()}@example.com`)).toBe(true);
  });
});

test.describe("confirmation email first name (anti-relay)", () => {
  test("keeps plain first names, including accents, apostrophes, hyphens and initials", () => {
    expect(firstNameOf("María José Pérez")).toBe("María");
    expect(firstNameOf("O'Connor Smith")).toBe("O'Connor");
    expect(firstNameOf("Jean-Luc Picard")).toBe("Jean-Luc");
    expect(firstNameOf("J. Pérez")).toBe("J.");
    expect(firstNameOf("  Ana  ")).toBe("Ana");
  });

  test("drops anything that looks like a URL, domain, address or code", () => {
    for (const name of [
      "bit.ly/premio Gana",
      "evil.com",
      "https://evil.example",
      "www",
      "wwwevil",
      "user@evil.example",
      "Gana$1000",
      "1-800-PREMIO",
      "<script>",
      "Ａｂｃ／ｄｅｆ",
      "Supercalifragilisticoespialidoso",
      "",
    ]) {
      expect(firstNameOf(name), name).toBeNull();
    }
  });
});
