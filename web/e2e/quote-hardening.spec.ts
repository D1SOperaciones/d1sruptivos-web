import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { NextRequest } from "next/server";
import { serviceOptions } from "../src/lib/data";
import { quoteRequestSchema } from "../src/lib/quote-schema";
import { deploymentEnvProblem, isStrictEnvironment, resolveQuoteConfig } from "../src/lib/quote/config";
import {
  GHL_MAX_RESPONSE_BYTES,
  resetGhlCustomFieldCache,
  sendLeadToGhlApi,
  type GhlApiConfig,
  type QuoteLead,
} from "../src/lib/quote/ghl-api";
import { handleQuote } from "../src/lib/quote/handler";
import {
  FAKE_CONTACT_ID,
  FAKE_LOCATION_ID,
  FAKE_PIPELINE_ID,
  FAKE_STAGE_ID,
  captureLogs,
  sendJson,
  startHttpStub,
} from "./ghl-fakes";

/**
 * Unit tests (no browser, no server) for the Fase 6 security review:
 * fail-closed behaviour with a missing / contradictory APP_ENV on a built
 * server, and bounded provider responses. Only the "desktop" project runs them.
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "unit tests run once (desktop project)");
});

const ENV_KEYS = [
  "NODE_ENV",
  "APP_ENV",
  "NEXT_PUBLIC_APP_ENV",
  "VERCEL_ENV",
  "NEXT_PUBLIC_VERCEL_ENV",
  "GHL_PRIVATE_TOKEN",
  "GHL_LOCATION_ID",
  "GHL_PIPELINE_ID",
  "GHL_PIPELINE_STAGE_ID",
  "GHL_WEBHOOK_URL",
  "SMTP_HOST",
  "TURNSTILE_SECRET_KEY",
] as const;

/** `process.env.NODE_ENV` is typed read-only; tests need to flip it. */
function setEnv(key: (typeof ENV_KEYS)[number], value: string | undefined): void {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

test.describe("APP_ENV missing or contradictory on a built server: fail closed", () => {
  let saved: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};
  test.beforeEach(() => {
    saved = {};
    for (const key of ENV_KEYS) {
      saved[key] = process.env[key];
      setEnv(key, undefined);
    }
  });
  test.afterEach(() => {
    for (const key of ENV_KEYS) setEnv(key, saved[key]);
  });

  function withRealSetup(): void {
    process.env.GHL_WEBHOOK_URL = "https://services.example.com/hook";
    process.env.TURNSTILE_SECRET_KEY = "dummy-non-test-secret-for-unit-test";
  }

  test("production server without APP_ENV (build nor runtime) refuses, even fully configured", () => {
    setEnv("NODE_ENV", "production");
    withRealSetup();
    expect(isStrictEnvironment()).toBe(true);
    expect(deploymentEnvProblem()).toContain("not declared");
    const res = resolveQuoteConfig();
    expect(res).toEqual({ ok: false, missing: ["APP_ENV (not declared on this production server)"] });
  });

  test("runtime APP_ENV=development cannot downgrade a production / staging build", () => {
    for (const built of ["production", "staging"]) {
      setEnv("NODE_ENV", "production");
      setEnv("APP_ENV", "development");
      setEnv("NEXT_PUBLIC_APP_ENV", built);
      withRealSetup();
      expect(isStrictEnvironment(), built).toBe(true);
      const res = resolveQuoteConfig();
      expect(res.ok, built).toBe(false);
      expect(!res.ok && res.missing.join(" "), built).toContain(`contradicts this ${built} build`);
    }
  });

  test("an explicit APP_ENV=development server (local / CI / E2E) may still simulate", () => {
    setEnv("NODE_ENV", "production");
    setEnv("APP_ENV", "development");
    expect(deploymentEnvProblem()).toBeNull();
    expect(isStrictEnvironment()).toBe(false);
    const res = resolveQuoteConfig();
    expect(res.ok && res.warnings.join(" ")).toContain("SIMULATED");
  });

  test("`next dev` without APP_ENV may still simulate", () => {
    setEnv("NODE_ENV", "development");
    expect(isStrictEnvironment()).toBe(false);
    expect(resolveQuoteConfig().ok).toBe(true);
  });

  test("the endpoint answers 503 (never simulated) and does not call Turnstile", async () => {
    setEnv("NODE_ENV", "production");
    let verified = false;
    const request = new NextRequest("http://localhost/api/quote", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.200" },
      body: JSON.stringify({
        name: "Prueba Entorno",
        company: "Empresa Entorno",
        email: "entorno@example.com",
        phone: "81 1234 5678",
        services: serviceOptions.slice(0, 1),
        budget: "",
        message: "Mensaje de prueba de entorno.",
        idempotencyKey: randomUUID(),
        turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
        qf_extra: "",
        elapsedMs: 9000,
      }),
    });
    const { result: res, logs } = await captureLogs(() =>
      handleQuote(request, {
        schedule: () => {},
        verifyTurnstile: async () => {
          verified = true;
          return { ok: true };
        },
      }),
    );
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe("service_unavailable");
    expect(body.simulated).toBeUndefined();
    expect(verified).toBe(false);
    expect(logs).toContain("MISCONFIGURED");
    expect(logs).toContain("APP_ENV");
  });
});

test.describe("GHL API: bounded responses", () => {
  test.beforeEach(() => resetGhlCustomFieldCache());

  const GHL: GhlApiConfig = {
    token: "pit-fake-token-never-logged-0123456789",
    locationId: FAKE_LOCATION_ID,
    pipelineId: FAKE_PIPELINE_ID,
    pipelineStageId: FAKE_STAGE_ID,
  };
  const SITE = "https://www.d1sruptivos.com";
  const lead: QuoteLead = {
    quote: quoteRequestSchema.parse({
      name: "Prueba Tamaño",
      company: "Empresa Tamaño",
      email: "tamano@example.com",
      phone: "81 1234 5678",
      services: serviceOptions.slice(0, 1),
      budget: "",
      message: "Mensaje de prueba.",
      idempotencyKey: randomUUID(),
      turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
      qf_extra: "",
      elapsedMs: 9000,
    }),
    submittedAt: new Date("2026-10-01T18:00:00.000Z"),
    siteUrl: SITE,
    pageUrl: `${SITE}/cotizar`,
  };
  const huge = `{"contact":{"id":"${FAKE_CONTACT_ID}"},"pad":"${"x".repeat(GHL_MAX_RESPONSE_BYTES)}"}`;

  for (const mode of ["content-length", "chunked"] as const) {
    test(`an oversized ${mode} response fails the step instead of being buffered`, async () => {
      const stub = await startHttpStub((req, res) => {
        if (req.path.endsWith("/customFields")) return sendJson(res, 200, { customFields: [] });
        if (req.path === "/contacts/upsert") {
          if (mode === "content-length") {
            res.writeHead(200, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(huge) });
            res.end(huge);
          } else {
            res.writeHead(200, { "Content-Type": "application/json" });
            for (let i = 0; i < huge.length; i += 64 * 1024) res.write(huge.slice(i, i + 64 * 1024));
            res.end();
          }
          return;
        }
        sendJson(res, 500, {});
      });
      try {
        await expect(
          sendLeadToGhlApi(GHL, lead, { baseUrl: stub.baseUrl, backoffMs: 20, timeoutMs: 2000, deadlineMs: 5000 }),
        ).rejects.toThrow("GHL upsert_contact failed: too large (200)");
        // Not retried (the contact may already have been written).
        expect(stub.requests.filter((r) => r.path === "/contacts/upsert")).toHaveLength(1);
      } finally {
        await stub.close();
      }
    });
  }
});
