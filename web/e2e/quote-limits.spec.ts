import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { NextRequest } from "next/server";
import { serviceOptions } from "../src/lib/data";
import { handleQuote } from "../src/lib/quote/handler";
import { isAllowedOrigin, siteOrigins } from "../src/lib/quote/http";
import { RATE_LIMITS } from "../src/lib/quote/rate-limit";

/**
 * Unit tests (no browser, no server, no network: Turnstile is stubbed) for
 * the same-origin guard behind a proxy and for the two rate-limit buckets.
 * Only the "desktop" project runs them.
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "unit tests run once (desktop project)");
});

function post(headers: Record<string, string>): Request {
  return new Request("http://internal/api/quote", { method: "POST", headers });
}

test.describe("isAllowedOrigin behind a proxy", () => {
  const SITE = siteOrigins("https://www.d1sruptivos.com");

  test("site origins include the www / apex twin", () => {
    expect(SITE).toEqual(["https://www.d1sruptivos.com", "https://d1sruptivos.com"]);
    expect(siteOrigins("https://staging.d1sruptivos.com")).toEqual([
      "https://staging.d1sruptivos.com",
      "https://www.staging.d1sruptivos.com",
    ]);
  });

  test("Host rewritten by the proxy, no X-Forwarded-Host: the public site still passes", () => {
    const headers = { origin: "https://www.d1sruptivos.com", host: "localhost:3000" };
    expect(isAllowedOrigin(post(headers), SITE)).toBe(true);
    expect(isAllowedOrigin(post({ ...headers, origin: "https://d1sruptivos.com" }), SITE)).toBe(true);
  });

  test("X-Forwarded-Host with several values: the first one is the public host", () => {
    const req = post({
      origin: "https://preview.example.net",
      host: "localhost:3000",
      "x-forwarded-host": "preview.example.net, localhost:3000",
    });
    expect(isAllowedOrigin(req)).toBe(true);
  });

  test("same host without a proxy (local dev) passes", () => {
    expect(isAllowedOrigin(post({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
  });

  test("foreign, look-alike, wrong-scheme and malformed origins are rejected", () => {
    for (const origin of [
      "https://evil.example",
      "https://www.d1sruptivos.com.evil.example",
      "https://evild1sruptivos.com",
      "http://www.d1sruptivos.com",
      "https://www.d1sruptivos.com:8443",
      "null",
      "not a url",
    ]) {
      expect(isAllowedOrigin(post({ origin, host: "localhost:3000" }), SITE), origin).toBe(false);
    }
  });

  test("a forged X-Forwarded-Host only matches the attacker's own origin, never the site", () => {
    // The trusted-origin list is fixed; a header cannot add the site to it.
    const req = post({ origin: "https://evil.example", "x-forwarded-host": "www.d1sruptivos.com" });
    expect(isAllowedOrigin(req, SITE)).toBe(false);
  });

  test("requests without Origin (server to server) are left to the other checks", () => {
    expect(isAllowedOrigin(post({ host: "localhost:3000" }), SITE)).toBe(true);
  });
});

test.describe("rate limit buckets", () => {
  function ip(): string {
    return `198.18.${randomInt(0, 255)}.${randomInt(1, 254)}`;
  }

  function quoteRequest(clientIp: string, overrides: Record<string, unknown> = {}): NextRequest {
    return new NextRequest("http://localhost/api/quote", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": clientIp },
      body: JSON.stringify({
        name: "Prueba Límite",
        company: "Empresa Límite",
        email: "limite@example.com",
        phone: "81 1234 5678",
        services: serviceOptions.slice(0, 1),
        budget: "",
        message: "Mensaje de prueba del límite.",
        idempotencyKey: randomUUID(),
        turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
        qf_extra: "",
        elapsedMs: 9000,
        ...overrides,
      }),
    });
  }

  const passTurnstile = { schedule: () => {}, verifyTurnstile: async () => ({ ok: true as const }) };
  const failTurnstile = {
    schedule: () => {},
    verifyTurnstile: async () => ({ ok: false as const, reason: "invalid" as const, codes: ["timeout-or-duplicate"] }),
  };

  test("invalid fields, expired Turnstile tokens and duplicates do not use up the 5/hour quota", async () => {
    const client = ip();
    // Field errors.
    for (let i = 0; i < 3; i++) {
      expect((await handleQuote(quoteRequest(client, { email: "nope" }), passTurnstile)).status).toBe(400);
    }
    // Expired / reused Turnstile tokens.
    for (let i = 0; i < 3; i++) {
      expect((await handleQuote(quoteRequest(client), failTurnstile)).status).toBe(400);
    }
    // One valid submission, retried with the same idempotency key.
    const key = randomUUID();
    expect((await handleQuote(quoteRequest(client, { idempotencyKey: key }), passTurnstile)).status).toBe(200);
    const retry = await handleQuote(quoteRequest(client, { idempotencyKey: key }), passTurnstile);
    expect(retry.status).toBe(200);
    expect((await retry.json()).duplicate).toBe(true);
    // Four more new submissions still fit (5 in total), the next one does not.
    for (let i = 0; i < RATE_LIMITS.submission - 1; i++) {
      expect((await handleQuote(quoteRequest(client), passTurnstile)).status, `submission #${i + 2}`).toBe(200);
    }
    const blocked = await handleQuote(quoteRequest(client), passTurnstile);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  test("a submission blocked by the quota can be retried later with the same key", async () => {
    const client = ip();
    for (let i = 0; i < RATE_LIMITS.submission; i++) {
      expect((await handleQuote(quoteRequest(client), passTurnstile)).status).toBe(200);
    }
    const key = randomUUID();
    expect((await handleQuote(quoteRequest(client, { idempotencyKey: key }), passTurnstile)).status).toBe(429);
    // The claim was released: from another IP the same key is a new submission, not "in progress".
    expect((await handleQuote(quoteRequest(ip(), { idempotencyKey: key }), passTurnstile)).status).toBe(200);
  });

  test("the flood guard stops a client sending garbage before Turnstile is called", async () => {
    const client = ip();
    let verifyCalls = 0;
    const counting = {
      schedule: () => {},
      verifyTurnstile: async () => {
        verifyCalls++;
        return { ok: false as const, reason: "invalid" as const, codes: [] };
      },
    };
    for (let i = 0; i < RATE_LIMITS.attempt; i++) {
      expect((await handleQuote(quoteRequest(client), counting)).status).toBe(400);
    }
    expect(verifyCalls).toBe(RATE_LIMITS.attempt);
    const blocked = await handleQuote(quoteRequest(client), counting);
    expect(blocked.status).toBe(429);
    expect(verifyCalls).toBe(RATE_LIMITS.attempt);
  });
});
