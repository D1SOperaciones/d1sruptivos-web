import { randomInt, randomUUID } from "node:crypto";
import { test as base, expect, type APIRequestContext } from "@playwright/test";

/**
 * API tests for POST /api/quote against the real route handler.
 *
 * They rely on the fallback mode: the E2E server (`next start`) must run
 * WITHOUT provider keys (no GHL_* / SMTP_* / TURNSTILE_* / UPSTASH_* in
 * .env.local) and without APP_ENV (local dev mode), so:
 *  - valid requests answer `{ ok: true, simulated: true }` and nothing is sent;
 *  - Turnstile uses Cloudflare's official "always passes" TEST secret (the
 *    server still calls siteverify, so these tests need internet access);
 *  - the rate limits run in memory (5 valid submissions and 30 attempts per
 *    hour per IP; see e2e/quote-limits.spec.ts for the bucket rules).
 * The delivery chain itself (GHL API, webhook, SMTP backup) is covered with
 * local fakes in e2e/quote-ghl.spec.ts.
 * Each test gets its own fake client IP (X-Forwarded-For, trusted only outside
 * Vercel) so the rate limit of one test does not leak into another.
 * Only the "desktop" project runs them: they test the server, not a viewport.
 */
const ENDPOINT = "/api/quote";

/** Dummy token accepted by Cloudflare's test secret (documented by Cloudflare). */
const TEST_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

function randomIp(): string {
  return `10.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`;
}

const test = base.extend<{ api: APIRequestContext }>({
  api: async ({ playwright, baseURL }, provide) => {
    const ctx = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
    });
    await provide(ctx);
    await ctx.dispose();
  },
});

function validPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: "Prueba API",
    company: "Empresa API",
    email: "api@example.com",
    phone: "+52 81 0000 0000",
    services: ["Desarrollo web"],
    budget: "",
    message: "Mensaje de prueba automatizada.",
    idempotencyKey: randomUUID(),
    turnstileToken: TEST_TOKEN,
    qf_extra: "",
    elapsedMs: 8000,
    ...overrides,
  };
}

test.describe("POST /api/quote", () => {
  test.beforeEach(() => {
    test.skip(test.info().project.name !== "desktop", "API tests run once (desktop project)");
  });

  test("valid payload in fallback mode answers a simulated success", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, { data: validPayload() });
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ ok: true, simulated: true });
  });

  test("same idempotency key is de-duplicated", async ({ api: request }) => {
    const payload = validPayload();
    const first = await request.post(ENDPOINT, { data: payload });
    expect(first.status()).toBe(200);
    const second = await request.post(ENDPOINT, { data: payload });
    expect(second.status()).toBe(200);
    expect(await second.json()).toEqual({ ok: true, duplicate: true });
  });

  test("empty payload returns 400 with the Spanish field errors", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ name: "", company: " ", email: "", phone: "", services: [], message: "" }),
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.fieldErrors).toEqual({
      name: "Cuéntanos tu nombre completo.",
      company: "¿Cómo se llama tu empresa o marca?",
      email: "Necesitamos un email para contactarte.",
      phone: "Déjanos un teléfono o WhatsApp.",
      services: "Selecciona al menos un servicio.",
      message: "Cuéntanos brevemente sobre tu proyecto.",
    });
  });

  test("bad formats return 400", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ email: "no-es-un-email", phone: "llámame", services: ["Hackeo"] }),
    });
    expect(res.status()).toBe(400);
    const { fieldErrors } = await res.json();
    expect(fieldErrors.email).toBe("Ese email no parece válido.");
    expect(fieldErrors.phone).toBe("Ese teléfono no parece válido.");
    expect(fieldErrors.services).toBe("Selecciona un servicio de la lista.");
  });

  test("over-long fields return 400", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ name: "a".repeat(101), message: "b".repeat(3001) }),
    });
    expect(res.status()).toBe(400);
    const { fieldErrors } = await res.json();
    expect(fieldErrors.name).toBe("Máximo 100 caracteres.");
    expect(fieldErrors.message).toBe("Máximo 3000 caracteres.");
  });

  test("CR/LF in single-line fields cannot inject headers (normalized)", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ name: "Prueba\r\nBcc: victim@example.com" }),
    });
    expect(res.status()).toBe(200);
  });

  test("email with CR/LF is rejected", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ email: "a@example.com\r\nBcc: victim@example.com" }),
    });
    expect(res.status()).toBe(400);
  });

  test("unknown keys, missing idempotency key and malformed JSON return 400", async ({ api: request }) => {
    const extra = await request.post(ENDPOINT, { data: validPayload({ isAdmin: true }) });
    expect(extra.status()).toBe(400);

    const noKey = validPayload();
    delete noKey.idempotencyKey;
    const missing = await request.post(ENDPOINT, { data: noKey });
    expect(missing.status()).toBe(400);

    const malformed = await request.post(ENDPOINT, {
      headers: { "Content-Type": "application/json" },
      data: "{nope",
    });
    expect(malformed.status()).toBe(400);
  });

  test("non-JSON content type returns 415", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, { form: { name: "x" } });
    expect(res.status()).toBe(415);
  });

  test("body over the size cap returns 413", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ message: "x".repeat(20_000) }),
    });
    expect(res.status()).toBe(413);
  });

  test("cross-origin browser request returns 403", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, {
      headers: { Origin: "https://evil.example" },
      data: validPayload(),
    });
    expect(res.status()).toBe(403);
  });

  test("filled honeypot is rejected with 400 and nothing is sent", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ qf_extra: "https://spam.example" }),
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.simulated).toBeUndefined();
  });

  test("missing Turnstile token returns 400", async ({ api: request }) => {
    const empty = await request.post(ENDPOINT, { data: validPayload({ turnstileToken: "" }) });
    expect(empty.status()).toBe(400);
    expect((await empty.json()).error).toBe("verification_failed");

    const noField = validPayload();
    delete noField.turnstileToken;
    const missing = await request.post(ENDPOINT, { data: noField });
    expect(missing.status()).toBe(400);
  });

  test("submission faster than the minimum fill time returns 400", async ({ api: request }) => {
    const res = await request.post(ENDPOINT, { data: validPayload({ elapsedMs: 800 }) });
    expect(res.status()).toBe(400);
    const missing = validPayload();
    delete missing.elapsedMs;
    expect((await request.post(ENDPOINT, { data: missing })).status()).toBe(400);
  });

  test("rate limit: 5 submissions per hour per IP, the 6th gets 429", async ({ api: request }) => {
    for (let i = 1; i <= 5; i++) {
      const res = await request.post(ENDPOINT, { data: validPayload() });
      expect(res.status(), `request #${i}`).toBe(200);
    }
    const blocked = await request.post(ENDPOINT, { data: validPayload() });
    expect(blocked.status()).toBe(429);
    expect(Number(blocked.headers()["retry-after"])).toBeGreaterThan(0);
    expect((await blocked.json()).error).toBe("rate_limited");
  });

  test("rate limit is per IP: another client still passes", async ({ api: request, playwright, baseURL }) => {
    for (let i = 0; i < 5; i++) await request.post(ENDPOINT, { data: validPayload() });
    expect((await request.post(ENDPOINT, { data: validPayload() })).status()).toBe(429);

    const other = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
    });
    const res = await other.post(ENDPOINT, { data: validPayload() });
    expect(res.status()).toBe(200);
    await other.dispose();
  });

  test("GET is not allowed", async ({ api: request }) => {
    const res = await request.get(ENDPOINT);
    expect(res.status()).toBe(405);
  });
});
