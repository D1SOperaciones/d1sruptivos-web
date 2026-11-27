import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { NextRequest } from "next/server";
import { serviceOptions } from "../src/lib/data";
import { handleQuote } from "../src/lib/quote/handler";
import {
  DEFAULT_TRUSTED_PROXY_HOPS,
  getClientIp,
  parseForwardedIp,
  parseTrustedProxyHops,
  rateLimitSubject,
} from "../src/lib/quote/rate-limit";
import {
  FAKE_LOCATION_ID,
  FAKE_PIPELINE_ID,
  FAKE_STAGE_ID,
  captureLogs,
  startFakeGhl,
} from "./ghl-fakes";

/**
 * Unit tests (no browser, no server) for the client IP used by the /api/quote
 * rate limit, Turnstile `remoteip` and Meta CAPI `client_ip_address`.
 * Only the "desktop" project runs them.
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "unit tests run once (desktop project)");
});

function withXff(value: string | null, extra: Record<string, string> = {}): Request {
  const headers = new Headers(extra);
  if (value !== null) headers.set("x-forwarded-for", value);
  return new Request("http://localhost/api/quote", { method: "POST", headers });
}

test.describe("TRUSTED_PROXY_HOPS parsing", () => {
  test("defaults to 1 when unset or blank", () => {
    expect(parseTrustedProxyHops(undefined)).toBe(DEFAULT_TRUSTED_PROXY_HOPS);
    expect(parseTrustedProxyHops("")).toBe(1);
    expect(parseTrustedProxyHops("  ")).toBe(1);
  });

  test("accepts integers from 1 to 5 only", () => {
    expect(parseTrustedProxyHops("1")).toBe(1);
    expect(parseTrustedProxyHops(" 2 ")).toBe(2);
    expect(parseTrustedProxyHops("5")).toBe(5);
    for (const bad of ["0", "6", "-1", "2abc", "1.5", "0x2", "1e1", "99", "two"]) {
      expect(parseTrustedProxyHops(bad), bad).toBeNull();
    }
  });
});

test.describe("X-Forwarded-For entry parsing", () => {
  test("keeps valid IPv4 / IPv6 and strips ports, brackets and zone ids", () => {
    expect(parseForwardedIp("203.0.113.7")).toBe("203.0.113.7");
    expect(parseForwardedIp(" 203.0.113.7:51234 ")).toBe("203.0.113.7");
    expect(parseForwardedIp("2001:DB8::1")).toBe("2001:db8::1");
    expect(parseForwardedIp("[2001:db8::1]:443")).toBe("2001:db8::1");
    expect(parseForwardedIp("[2001:db8::1]")).toBe("2001:db8::1");
    expect(parseForwardedIp("fe80::1%eth0")).toBe("fe80::1");
  });

  test("unmaps IPv4-mapped IPv6 so both spellings share a bucket", () => {
    expect(parseForwardedIp("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(parseForwardedIp("[::FFFF:203.0.113.7]:80")).toBe("203.0.113.7");
  });

  test("rejects anything that is not an IP", () => {
    for (const bad of ["unknown", "", "evil.example", "203.0.113", "256.1.1.1", "1.2.3.4.5", "<script>", "a".repeat(80)]) {
      expect(parseForwardedIp(bad), bad).toBeNull();
    }
  });
});

test.describe("getClientIp", () => {
  test("1 hop (default): right-most entry, client-forged entries on the left are ignored", () => {
    expect(getClientIp(withXff("198.51.100.1"), 1)).toBe("198.51.100.1");
    expect(getClientIp(withXff("6.6.6.6, 7.7.7.7, 198.51.100.1"), 1)).toBe("198.51.100.1");
  });

  test("2 hops (Hostinger CDN): second entry from the right", () => {
    expect(getClientIp(withXff("6.6.6.6, 198.51.100.1, 10.0.0.2"), 2)).toBe("198.51.100.1");
  });

  test("chain shorter than the hops: left-most entry (written by the first proxy)", () => {
    expect(getClientIp(withXff("198.51.100.1"), 3)).toBe("198.51.100.1");
  });

  test("empty entries and whitespace are skipped", () => {
    expect(getClientIp(withXff(" , 198.51.100.1 ,, "), 1)).toBe("198.51.100.1");
  });

  test("missing header, or an invalid entry at the trusted position, is 'unknown'", () => {
    expect(getClientIp(withXff(null), 1)).toBe("unknown");
    expect(getClientIp(withXff(""), 1)).toBe("unknown");
    expect(getClientIp(withXff("198.51.100.1, garbage"), 1)).toBe("unknown");
    // No fallback to a client-controlled entry when the trusted one is bad.
    expect(getClientIp(withXff("198.51.100.1, unknown"), 1)).toBe("unknown");
  });

  test("X-Real-IP is never used", () => {
    expect(getClientIp(withXff(null, { "x-real-ip": "6.6.6.6" }), 1)).toBe("unknown");
    expect(getClientIp(withXff("198.51.100.1", { "x-real-ip": "6.6.6.6" }), 1)).toBe("198.51.100.1");
  });

  test("reads TRUSTED_PROXY_HOPS from the environment, falling back to 1 when invalid", () => {
    const saved = process.env.TRUSTED_PROXY_HOPS;
    try {
      process.env.TRUSTED_PROXY_HOPS = "2";
      expect(getClientIp(withXff("6.6.6.6, 198.51.100.1, 10.0.0.2"))).toBe("198.51.100.1");
      process.env.TRUSTED_PROXY_HOPS = "2abc";
      expect(getClientIp(withXff("6.6.6.6, 198.51.100.1, 10.0.0.2"))).toBe("10.0.0.2");
    } finally {
      if (saved === undefined) delete process.env.TRUSTED_PROXY_HOPS;
      else process.env.TRUSTED_PROXY_HOPS = saved;
    }
  });
});

test.describe("rate-limit subject", () => {
  test("IPv4 and 'unknown' are used as is", () => {
    expect(rateLimitSubject("203.0.113.7")).toBe("203.0.113.7");
    expect(rateLimitSubject("unknown")).toBe("unknown");
  });

  test("IPv6 collapses to its /64 regardless of spelling", () => {
    const subject = rateLimitSubject("2001:db8:aa:bb::1");
    expect(subject).toBe("2001:db8:aa:bb::/64");
    expect(rateLimitSubject("2001:0db8:00aa:00bb:ffff:1:2:3")).toBe(subject);
    expect(rateLimitSubject("2001:db8:aa:bb:0:0:0:9")).toBe(subject);
    expect(rateLimitSubject("2001:db8:aa:bc::1")).not.toBe(subject);
    expect(rateLimitSubject("::1")).toBe("0:0:0:0::/64");
    expect(rateLimitSubject("::")).toBe("0:0:0:0::/64");
    expect(rateLimitSubject("64:ff9b::203.0.113.7")).toBe("64:ff9b:0:0::/64");
  });
});

test.describe("same IP for the rate limit, Turnstile and Meta CAPI", () => {
  const ENV_KEYS = [
    "APP_ENV",
    "NEXT_PUBLIC_APP_ENV",
    "VERCEL_ENV",
    "TRUSTED_PROXY_HOPS",
    "GHL_PRIVATE_TOKEN",
    "GHL_LOCATION_ID",
    "GHL_PIPELINE_ID",
    "GHL_PIPELINE_STAGE_ID",
    "GHL_WEBHOOK_URL",
    "SMTP_HOST",
    "TURNSTILE_SECRET_KEY",
    "META_CAPI_ACCESS_TOKEN",
    "NEXT_PUBLIC_META_PIXEL_ID",
  ] as const;
  let saved: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};
  const realFetch = globalThis.fetch;

  test.beforeEach(() => {
    saved = {};
    for (const key of ENV_KEYS) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
  });
  test.afterEach(() => {
    globalThis.fetch = realFetch;
    for (const key of ENV_KEYS) {
      const value = saved[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  test("the trusted X-Forwarded-For entry reaches Turnstile and Meta CAPI unchanged", async () => {
    process.env.GHL_PRIVATE_TOKEN = "pit-fake-token-never-logged-0123456789";
    process.env.GHL_LOCATION_ID = FAKE_LOCATION_ID;
    process.env.GHL_PIPELINE_ID = FAKE_PIPELINE_ID;
    process.env.GHL_PIPELINE_STAGE_ID = FAKE_STAGE_ID;
    process.env.META_CAPI_ACCESS_TOKEN = "EAAB-test-capi-token-never-logged";
    process.env.NEXT_PUBLIC_META_PIXEL_ID = "100000000000001";
    process.env.TRUSTED_PROXY_HOPS = "1";

    // Only the Graph API call is intercepted; the fake GHL server is real HTTP.
    const graphBodies: string[] = [];
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith("https://graph.facebook.com/")) {
        graphBodies.push(typeof init?.body === "string" ? init.body : "");
        return Response.json({ events_received: 1 });
      }
      return realFetch(input, init);
    };

    const ghl = await startFakeGhl();
    try {
      const turnstileIps: (string | null)[] = [];
      const tasks: (() => Promise<unknown>)[] = [];
      const request = new NextRequest("http://localhost/api/quote", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          // A forged left entry + the address Hostinger's proxy appended.
          "x-forwarded-for": "6.6.6.6, 198.51.100.77",
          "x-real-ip": "7.7.7.7",
          cookie: "d1s_consent=v1:a1:m1:1759190400",
        },
        body: JSON.stringify({
          name: "Prueba IP",
          company: "Empresa IP",
          email: "ip@example.com",
          phone: "81 1234 5678",
          services: serviceOptions.slice(0, 1),
          budget: "",
          message: "Mensaje de prueba de IP.",
          idempotencyKey: randomUUID(),
          turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
          qf_extra: "",
          elapsedMs: 9000,
        }),
      });
      const { result: res } = await captureLogs(() =>
        handleQuote(request, {
          schedule: (task) => {
            if (typeof task === "function") tasks.push(task);
          },
          verifyTurnstile: async (_secret, _token, remoteIp) => {
            turnstileIps.push(remoteIp);
            return { ok: true };
          },
          ghlTransport: { baseUrl: ghl.baseUrl, backoffMs: 20, timeoutMs: 1000, deadlineMs: 4000 },
        }),
      );
      expect(res.status).toBe(200);
      await captureLogs(() => Promise.all(tasks.map((t) => t())));

      expect(turnstileIps).toEqual(["198.51.100.77"]);
      expect(graphBodies).toHaveLength(1);
      expect(JSON.parse(graphBodies[0]).data[0].user_data.client_ip_address).toBe("198.51.100.77");
    } finally {
      await ghl.close();
    }
  });
});
