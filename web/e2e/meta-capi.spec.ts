import { createHash, randomInt, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import { expect, test } from "@playwright/test";
import type { ClaimResult } from "../src/lib/quote/idempotency";
import {
  META_CAPI_TIMEOUT_MS,
  META_GRAPH_API_BASE_URL,
  META_GRAPH_API_VERSION,
  normalizePhoneForMeta,
  prepareMetaLead,
  readMetaCapiConfig,
  type MetaRequestLike,
  type PrepareMetaLeadArgs,
} from "../src/lib/quote/meta-capi";

/**
 * Unit tests for the server-side Meta Conversions API Lead
 * (src/lib/quote/meta-capi.ts). Nothing reaches Meta: the Graph API base URL
 * is injected BY PARAMETER and points to a local HTTP server. Only the
 * "desktop" project runs them.
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "unit tests run once (desktop project)");
});

const PIXEL_ID = "100000000000001";
const TOKEN = "EAAB-test-capi-token-never-logged";
const KEY = "3f1c2b7e-8a4d-4c1e-9b2a-5d6e7f809a1b";
const FBP = "fb.1.1759190400000.1234567890";
const FBC = "fb.1.1759190400000.IwAR0abcDEF_ghi-123";
const UA = "Mozilla/5.0 (E2E) Chrome/140";
const SUBMITTED_AT = new Date("2026-09-30T18:00:00.000Z");
const ENV = { META_CAPI_ACCESS_TOKEN: TOKEN, NEXT_PUBLIC_META_PIXEL_ID: PIXEL_ID };

function fakeRequest(cookies: Record<string, string>, userAgent: string | null = UA): MetaRequestLike {
  const headers = new Headers();
  if (userAgent) headers.set("user-agent", userAgent);
  return {
    headers,
    cookies: { get: (name) => (name in cookies ? { value: cookies[name] } : undefined) },
  };
}

const CONSENT_ALL = "v1:a1:m1:1759190400";

interface Captured {
  method: string;
  url: string;
  headers: IncomingMessage["headers"];
  body: unknown;
}

/** Local stand-in for graph.facebook.com. */
async function startGraphStub(
  handler: (req: IncomingMessage, res: ServerResponse) => void = (_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ events_received: 1, fbtrace_id: "stub" }));
  },
): Promise<{ baseUrl: string; requests: Captured[]; close: () => Promise<void> }> {
  const requests: Captured[] = [];
  const sockets = new Set<Socket>();
  const server: Server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => (raw += chunk.toString("utf8")));
    req.on("end", () => {
      requests.push({
        method: req.method ?? "",
        url: req.url ?? "",
        headers: req.headers,
        body: raw ? JSON.parse(raw) : null,
      });
      handler(req, res);
    });
  });
  server.on("connection", (socket) => sockets.add(socket));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

function args(overrides: Partial<PrepareMetaLeadArgs> = {}): PrepareMetaLeadArgs {
  return {
    request: fakeRequest({ d1s_consent: CONSENT_ALL, _fbp: FBP, _fbc: FBC }),
    quote: { idempotencyKey: KEY, email: " Prospecto@Example.COM ", phone: "81 1234 5678" },
    claim: "claimed",
    delivered: true,
    ip: "203.0.113.7",
    submittedAt: SUBMITTED_AT,
    eventSourceUrl: "https://www.d1sruptivos.com/cotizar",
    strict: false,
    env: ENV,
    ...overrides,
  };
}

/** Collects console output produced while `fn` runs. */
async function captureLogs(fn: () => Promise<void>): Promise<string> {
  const lines: string[] = [];
  const original = { error: console.error, warn: console.warn, info: console.info };
  const collect = (...parts: unknown[]) => {
    lines.push(parts.map((p) => (typeof p === "string" ? p : JSON.stringify(p))).join(" "));
  };
  console.error = collect;
  console.warn = collect;
  console.info = collect;
  try {
    await fn();
  } finally {
    Object.assign(console, original);
  }
  return lines.join("\n");
}

test.describe("Meta CAPI Lead payload", () => {
  test("uses the fixed Graph API URL and current version", () => {
    expect(META_GRAPH_API_BASE_URL).toBe("https://graph.facebook.com");
    expect(META_GRAPH_API_VERSION).toMatch(/^v\d+\.0$/);
    expect(META_CAPI_TIMEOUT_MS).toBeLessThanOrEqual(3000);
  });

  test("sends exactly the contract payload: event_id = idempotency key, no PII, fbp/fbc from cookies", async () => {
    const stub = await startGraphStub();
    try {
      const plan = prepareMetaLead(args({ transport: { baseUrl: stub.baseUrl } }));
      expect(plan.send).toBe(true);
      if (!plan.send) return;
      await plan.run();

      expect(stub.requests).toHaveLength(1);
      const [req] = stub.requests;
      expect(req.method).toBe("POST");
      expect(req.url).toBe(`/${META_GRAPH_API_VERSION}/${PIXEL_ID}/events`);
      expect(req.url).not.toContain(TOKEN);
      expect(req.headers["content-type"]).toContain("application/json");
      expect(req.body).toEqual({
        data: [
          {
            event_name: "Lead",
            event_time: Math.floor(SUBMITTED_AT.getTime() / 1000),
            event_id: KEY,
            action_source: "website",
            event_source_url: "https://www.d1sruptivos.com/cotizar",
            user_data: {
              client_ip_address: "203.0.113.7",
              client_user_agent: UA,
              fbp: FBP,
              fbc: FBC,
            },
          },
        ],
        access_token: TOKEN,
      });
      const serialized = JSON.stringify(req.body);
      expect(serialized).not.toMatch(/prospecto|example\.com|81 ?1234 ?5678|8112345678|"em"|"ph"/i);
    } finally {
      await stub.close();
    }
  });

  test("omits fbp/fbc when the cookies are missing or malformed, and an unknown IP", () => {
    const missing = prepareMetaLead(args({ request: fakeRequest({ d1s_consent: CONSENT_ALL }), ip: "unknown" }));
    expect(missing.send && missing.event.user_data).toEqual({ client_user_agent: UA });

    const junk = prepareMetaLead(
      args({ request: fakeRequest({ d1s_consent: CONSENT_ALL, _fbp: "<script>", _fbc: "fb.1.x.y" }) }),
    );
    expect(junk.send && junk.event.user_data.fbp).toBeUndefined();
    expect(junk.send && junk.event.user_data.fbc).toBeUndefined();
  });

  test("adds test_event_code only when META_TEST_EVENT_CODE is valid", () => {
    expect(readMetaCapiConfig({ ...ENV, META_TEST_EVENT_CODE: "TEST12345" })).toMatchObject({
      ok: true,
      config: { testEventCode: "TEST12345" },
    });
    expect(readMetaCapiConfig({ ...ENV, META_TEST_EVENT_CODE: "nope" })).toMatchObject({
      ok: true,
      config: { testEventCode: null },
    });
  });

  test("hashed email/phone only with META_CAPI_SEND_HASHED_PII=true (requires legal approval)", async () => {
    expect(readMetaCapiConfig(ENV)).toMatchObject({ ok: true, config: { sendHashedPii: false } });
    for (const value of ["1", "yes", "TRUE ", "on"]) {
      const res = readMetaCapiConfig({ ...ENV, META_CAPI_SEND_HASHED_PII: value });
      expect(res.ok && res.config.sendHashedPii, value).toBe(false);
    }

    const plan = prepareMetaLead(args({ env: { ...ENV, META_CAPI_SEND_HASHED_PII: "true" } }));
    const sha = (v: string) => createHash("sha256").update(v).digest("hex");
    expect(plan.send && plan.event.user_data.em).toEqual([sha("prospecto@example.com")]);
    expect(plan.send && plan.event.user_data.ph).toEqual([sha("528112345678")]);
  });

  test("phone normalization keeps the country code and drops symbols / leading zeros", () => {
    expect(normalizePhoneForMeta("+52 (81) 1234-5678")).toBe("528112345678");
    expect(normalizePhoneForMeta("81 1234 5678")).toBe("528112345678");
    expect(normalizePhoneForMeta("+1 415 555 0100")).toBe("14155550100");
    expect(normalizePhoneForMeta("12345")).toBeNull();
  });
});

test.describe("Meta CAPI Lead gates", () => {
  test("nothing is sent without marketing consent", () => {
    for (const cookie of [undefined, "", "v1:a1:m0:1759190400", "v2:a1:m1:1759190400", "garbage"]) {
      const cookies: Record<string, string> = { _fbp: FBP };
      if (cookie !== undefined) cookies.d1s_consent = cookie;
      expect(prepareMetaLead(args({ request: fakeRequest(cookies) })), String(cookie)).toEqual({
        send: false,
        reason: "no_marketing_consent",
      });
    }
  });

  test("nothing is sent on duplicate / replayed submissions", () => {
    for (const claim of ["duplicate-done", "duplicate-pending"] satisfies ClaimResult[]) {
      expect(prepareMetaLead(args({ claim }))).toEqual({ send: false, reason: "not_claimed" });
    }
  });

  test("nothing is sent when no real channel delivered the lead (simulated fallback)", () => {
    expect(prepareMetaLead(args({ delivered: false }))).toEqual({ send: false, reason: "not_delivered" });
  });

  test("nothing is sent without token or pixel id, and the response path is unaffected", async () => {
    const logs = await captureLogs(async () => {
      expect(prepareMetaLead(args({ env: { NEXT_PUBLIC_META_PIXEL_ID: PIXEL_ID } }))).toEqual({
        send: false,
        reason: "missing_token",
      });
      expect(prepareMetaLead(args({ env: { META_CAPI_ACCESS_TOKEN: TOKEN } }))).toEqual({
        send: false,
        reason: "missing_pixel_id",
      });
      expect(
        prepareMetaLead(args({ env: { META_CAPI_ACCESS_TOKEN: TOKEN, NEXT_PUBLIC_META_PIXEL_ID: "abc" } })),
      ).toEqual({ send: false, reason: "invalid_pixel_id" });
    });
    expect(logs).toContain("[quote] meta capi skipped: not configured");
    expect(logs).not.toContain(TOKEN);
  });
});

test.describe("Meta CAPI failures never break the request", () => {
  test("a hung Graph API is aborted by the timeout; run() resolves and logs without the token", async () => {
    const stub = await startGraphStub(() => {
      // never answer
    });
    try {
      const plan = prepareMetaLead(args({ transport: { baseUrl: stub.baseUrl, timeoutMs: 300 } }));
      expect(plan.send).toBe(true);
      if (!plan.send) return;
      const started = Date.now();
      const logs = await captureLogs(() => plan.run());
      expect(Date.now() - started).toBeLessThan(2000);
      expect(logs).toContain("[quote] meta capi failed");
      expect(logs).toMatch(/timeout|abort/i);
      expect(logs).not.toContain(TOKEN);
    } finally {
      await stub.close();
    }
  });

  test("an error response is logged with codes only (no token, no Meta message)", async () => {
    const stub = await startGraphStub((_req, res) => {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          error: { message: `Invalid token ${TOKEN} for prospecto@example.com`, type: "OAuthException", code: 190 },
        }),
      );
    });
    try {
      const plan = prepareMetaLead(args({ transport: { baseUrl: stub.baseUrl } }));
      if (!plan.send) throw new Error("expected a send plan");
      const logs = await captureLogs(() => plan.run());
      expect(logs).toContain("Meta CAPI responded 400 (OAuthException, code 190)");
      expect(logs).not.toContain(TOKEN);
      expect(logs).not.toContain("prospecto@example.com");
    } finally {
      await stub.close();
    }
  });

  test("redirects are not followed", async () => {
    const target = await startGraphStub();
    const redirector = await startGraphStub((_req, res) => {
      res.writeHead(307, { Location: `${target.baseUrl}/steal` });
      res.end();
    });
    try {
      const plan = prepareMetaLead(args({ transport: { baseUrl: redirector.baseUrl } }));
      if (!plan.send) throw new Error("expected a send plan");
      const logs = await captureLogs(() => plan.run());
      expect(logs).toContain("[quote] meta capi failed");
      expect(target.requests).toHaveLength(0);
    } finally {
      await redirector.close();
      await target.close();
    }
  });
});

test.describe("POST /api/quote with marketing consent", () => {
  test("still answers normally and de-duplicates (CAPI is never on the response path)", async ({
    playwright,
    baseURL,
  }) => {
    const api = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: {
        "X-Forwarded-For": `10.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`,
        Cookie: `d1s_consent=${CONSENT_ALL}; _fbp=${FBP}; _fbc=${FBC}`,
      },
    });
    try {
      const data = {
        name: "Prueba CAPI",
        company: "Empresa CAPI",
        email: "capi@example.com",
        phone: "+52 81 0000 0000",
        services: ["Desarrollo web"],
        budget: "",
        message: "Mensaje de prueba automatizada.",
        idempotencyKey: randomUUID(),
        turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
        qf_extra: "",
        elapsedMs: 8000,
      };
      const first = await api.post("/api/quote", { data });
      expect(first.status()).toBe(200);
      expect(await first.json()).toEqual({ ok: true, simulated: true });
      const second = await api.post("/api/quote", { data });
      expect(await second.json()).toEqual({ ok: true, duplicate: true });
    } finally {
      await api.dispose();
    }
  });
});
