import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

/**
 * API tests for POST /api/quote against the real route handler.
 *
 * They rely on the fallback mode: the E2E server (`next start`) must run
 * WITHOUT provider keys (no RESEND_API_KEY / GHL_WEBHOOK_URL in .env.local),
 * so valid requests answer `{ ok: true, simulated: true }` and nothing is sent.
 * Only the "desktop" project runs them: they test the server, not a viewport.
 */
const ENDPOINT = "/api/quote";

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
    ...overrides,
  };
}

test.describe("POST /api/quote", () => {
  test.beforeEach(() => {
    test.skip(test.info().project.name !== "desktop", "API tests run once (desktop project)");
  });

  test("valid payload in fallback mode answers a simulated success", async ({ request }) => {
    const res = await request.post(ENDPOINT, { data: validPayload() });
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ ok: true, simulated: true });
  });

  test("same idempotency key is de-duplicated", async ({ request }) => {
    const payload = validPayload();
    const first = await request.post(ENDPOINT, { data: payload });
    expect(first.status()).toBe(200);
    const second = await request.post(ENDPOINT, { data: payload });
    expect(second.status()).toBe(200);
    expect(await second.json()).toEqual({ ok: true, duplicate: true });
  });

  test("empty payload returns 400 with the Spanish field errors", async ({ request }) => {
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

  test("bad formats return 400", async ({ request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ email: "no-es-un-email", phone: "llámame", services: ["Hackeo"] }),
    });
    expect(res.status()).toBe(400);
    const { fieldErrors } = await res.json();
    expect(fieldErrors.email).toBe("Ese email no parece válido.");
    expect(fieldErrors.phone).toBe("Ese teléfono no parece válido.");
    expect(fieldErrors.services).toBe("Selecciona un servicio de la lista.");
  });

  test("over-long fields return 400", async ({ request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ name: "a".repeat(101), message: "b".repeat(3001) }),
    });
    expect(res.status()).toBe(400);
    const { fieldErrors } = await res.json();
    expect(fieldErrors.name).toBe("Máximo 100 caracteres.");
    expect(fieldErrors.message).toBe("Máximo 3000 caracteres.");
  });

  test("CR/LF in single-line fields cannot inject headers (normalized)", async ({ request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ name: "Prueba\r\nBcc: victim@example.com" }),
    });
    expect(res.status()).toBe(200);
  });

  test("email with CR/LF is rejected", async ({ request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ email: "a@example.com\r\nBcc: victim@example.com" }),
    });
    expect(res.status()).toBe(400);
  });

  test("unknown keys, missing idempotency key and malformed JSON return 400", async ({ request }) => {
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

  test("non-JSON content type returns 415", async ({ request }) => {
    const res = await request.post(ENDPOINT, { form: { name: "x" } });
    expect(res.status()).toBe(415);
  });

  test("body over the size cap returns 413", async ({ request }) => {
    const res = await request.post(ENDPOINT, {
      data: validPayload({ message: "x".repeat(20_000) }),
    });
    expect(res.status()).toBe(413);
  });

  test("cross-origin browser request returns 403", async ({ request }) => {
    const res = await request.post(ENDPOINT, {
      headers: { Origin: "https://evil.example" },
      data: validPayload(),
    });
    expect(res.status()).toBe(403);
  });

  test("GET is not allowed", async ({ request }) => {
    const res = await request.get(ENDPOINT);
    expect(res.status()).toBe(405);
  });
});
