import type { Page, Request } from "@playwright/test";
import * as Sentry from "@sentry/nextjs";
import type { ErrorEvent } from "@sentry/nextjs";
import { expect, test } from "./fixtures";
import { E2E_SENTRY_DSN, SENTRY_TUNNEL_PATH, isSentryTunnelUrl } from "./sentry-env";
import {
  baseSentryOptions,
  resolveSentryDsn,
  resolveSentryEnvironment,
  scrubEvent,
  scrubText,
  stripQuery,
} from "../src/lib/monitoring/sentry";
import { logQuote } from "../src/lib/quote/log";
import { buildQuoteSentryReport } from "../src/lib/quote/report";

/**
 * Error monitoring (Sentry). Browser checks use the fake DSN injected by
 * playwright.config.ts; the tunnel is intercepted with `page.route`, so no
 * request ever leaves for sentry.io. Run once (desktop project).
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "runs once (desktop project)");
});

const CLIENT_ERROR = "e2e-sentry-client-error";
const KEY = "12345678-1234-4123-8123-123456789012";

/** Records envelopes posted to the tunnel; answers them locally. */
async function captureTunnel(page: Page): Promise<{ url: string; body: string }[]> {
  const envelopes: { url: string; body: string }[] = [];
  await page.route(isSentryTunnelUrl, async (route) => {
    envelopes.push({ url: route.request().url(), body: route.request().postData() ?? "" });
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  return envelopes;
}

function recordSentryHosts(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (request: Request) => {
    if (/sentry\.io/.test(new URL(request.url()).hostname)) seen.push(request.url());
  });
  return seen;
}

/** Throws an uncaught error in the page, like a real client-side bug. */
async function throwClientError(page: Page): Promise<void> {
  await page.evaluate((message) => {
    setTimeout(() => {
      throw new Error(message);
    }, 0);
  }, CLIENT_ERROR);
}

test.describe("Sentry in the browser (fake DSN)", () => {
  test.skip(!E2E_SENTRY_DSN, "build without DSN (E2E_SENTRY_DSN=off)");

  test("a client error is sent to the same-origin /monitoring tunnel, without PII", async ({ page }) => {
    const envelopes = await captureTunnel(page);
    const direct = recordSentryHosts(page);
    await page.goto("/");
    await page.waitForLoadState("load");

    const errorEnvelope = page.waitForRequest(
      (request) =>
        isSentryTunnelUrl(new URL(request.url())) && (request.postData() ?? "").includes(CLIENT_ERROR),
    );
    await throwClientError(page);
    const request = await errorEnvelope;

    const url = new URL(request.url());
    expect(url.pathname).toBe(SENTRY_TUNNEL_PATH);

    const body = request.postData() ?? "";
    // The tunnel must be able to tell which project the envelope is for.
    // @sentry/nextjs < 11.19 puts it in the query (`?o=1&p=1`); from 11.19 the
    // managed tunnel reads the DSN from the envelope header instead.
    const header = JSON.parse(body.split("\n", 1)[0] ?? "{}") as { dsn?: string };
    const routedByQuery = url.searchParams.get("o") === "1" && url.searchParams.get("p") === "1";
    expect(routedByQuery || header.dsn === E2E_SENTRY_DSN, `tunnel URL ${url.search}, envelope dsn ${header.dsn}`).toBe(true);

    // The E2E server declares APP_ENV=development (playwright.config.ts).
    expect(body).toContain('"environment":"development"');
    expect(body).not.toContain("{{auto}}"); // no IP address inference
    expect(body).not.toContain("d1s_consent"); // no cookies
    // The `request` event fires before the route handler records the envelope: poll.
    await expect.poll(() => envelopes.some((e) => e.body.includes(CLIENT_ERROR))).toBe(true);
    expect(direct).toEqual([]);
  });

  test("Sentry stores no cookies and nothing in web storage", async ({ page, context }) => {
    await captureTunnel(page);
    await page.goto("/cotizar");
    await page.waitForLoadState("load");
    await throwClientError(page);
    await page.waitForTimeout(1000);

    const cookies = await context.cookies();
    expect(cookies.map((c) => c.name).filter((name) => /sentry/i.test(name))).toEqual([]);
    const storageKeys = await page.evaluate(() => [
      ...Object.keys(window.localStorage),
      ...Object.keys(window.sessionStorage),
    ]);
    expect(storageKeys.filter((key) => /sentry/i.test(key))).toEqual([]);
  });
});

test.describe("Sentry without DSN", () => {
  test.skip(!!E2E_SENTRY_DSN, "only with E2E_SENTRY_DSN=off (build without DSN)");

  test("no request is made to the tunnel or to sentry.io", async ({ page }) => {
    const envelopes = await captureTunnel(page);
    const direct = recordSentryHosts(page);
    await page.goto("/");
    await page.waitForLoadState("load");
    await throwClientError(page);
    await page.waitForTimeout(2000);
    expect(envelopes).toEqual([]);
    expect(direct).toEqual([]);
  });
});

test.describe("Sentry helpers (unit)", () => {
  test("DSN validation: missing, empty or malformed disables Sentry", () => {
    expect(resolveSentryDsn(undefined)).toBeNull();
    expect(resolveSentryDsn("")).toBeNull();
    expect(resolveSentryDsn("   ")).toBeNull();
    expect(resolveSentryDsn("not-a-dsn")).toBeNull();
    expect(resolveSentryDsn("http://abc@o1.ingest.sentry.io/1")).toBeNull();
    expect(resolveSentryDsn(" https://abc123@o1.ingest.us.sentry.io/42 ")).toBe(
      "https://abc123@o1.ingest.us.sentry.io/42",
    );
  });

  test("environment is the declared app env, 'local' otherwise", () => {
    expect(resolveSentryEnvironment("production")).toBe("production");
    expect(resolveSentryEnvironment("staging")).toBe("staging");
    expect(resolveSentryEnvironment(undefined)).toBe("local");
    expect(resolveSentryEnvironment("")).toBe("local");
  });

  test("scrubbing masks e-mails and phones but keeps the UUID reference", () => {
    expect(scrubText("to: ana.perez+x@empresa.com.mx failed")).toBe("to: [email] failed");
    expect(scrubText("tel +52 55 1234 5678.")).toBe("tel [phone].");
    expect(scrubText("call 5512345678")).toBe("call [phone]");
    expect(scrubText(`key ${KEY}`)).toBe(`key ${KEY}`);
    expect(stripQuery("/cotizar?email=a@b.co#x")).toBe("/cotizar");
  });

  test("scrubEvent drops request body, cookies, query and user", () => {
    const event = scrubEvent({
      type: undefined,
      message: "lead a@b.co",
      user: { ip_address: "1.2.3.4", email: "a@b.co" },
      request: {
        url: "https://www.d1sruptivos.com/api/quote?x=1",
        data: '{"email":"a@b.co","phone":"5512345678"}',
        cookies: { d1s_consent: "1" },
        query_string: "x=1",
      },
      extra: { note: "phone 5512345678" },
    });
    expect(event.user).toBeUndefined();
    expect(event.request).toEqual({ url: "https://www.d1sruptivos.com/api/quote" });
    expect(event.message).toBe("lead [email]");
    expect(event.extra).toEqual({ note: "phone [phone]" });
  });

  test("quote reports carry the key and flags, never the lead summary", () => {
    const report = buildQuoteSentryReport("CRM webhook failed", {
      key: KEY,
      error: "Error: rejected recipient ana@empresa.com",
      emailDelivered: true,
      missing: ["SMTP_PASS"],
      lead: { name: "A***", email: "a***@empresa.com", company: "Empresa" },
    });
    expect(report.message).toBe("[quote] CRM webhook failed");
    expect(report.fingerprint).toEqual(["quote", "CRM webhook failed"]);
    expect(report.tags).toEqual({ area: "quote", "quote.event": "CRM webhook failed", "quote.key": KEY });
    expect(report.context).toEqual({
      key: KEY,
      error: "Error: rejected recipient [email]",
      emailDelivered: true,
      missing: ["SMTP_PASS"],
    });
    expect(JSON.stringify(report)).not.toContain("Empresa");
  });

  test("logQuote('error') produces one scrubbed Sentry event (offline SDK)", async () => {
    const events: ErrorEvent[] = [];
    const base = baseSentryOptions("https://e2e0public0key@o1.ingest.sentry.io/1", "e2e");
    Sentry.init({
      ...base,
      tracesSampleRate: 0,
      // Offline: events are inspected and dropped, nothing is sent.
      transport: () => ({ send: async () => ({}), flush: async () => true }),
      beforeSend: (event) => {
        events.push(base.beforeSend(event));
        return null;
      },
    });
    const silence = console.error;
    console.error = () => {};
    try {
      logQuote("info", "quote delivered", { key: KEY });
      logQuote("error", "internal email failed", {
        key: KEY,
        error: "Error: invalid to ana@empresa.com",
        lead: { email: "a***@empresa.com" },
      });
      await Sentry.flush(2000);
    } finally {
      console.error = silence;
      await Sentry.getClient()?.close(2000);
    }
    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event.message).toBe("[quote] internal email failed");
    expect(event.level).toBe("error");
    expect(event.tags).toMatchObject({ area: "quote", "quote.key": KEY });
    expect(event.fingerprint).toEqual(["quote", "internal email failed"]);
    expect(event.contexts?.quote).toEqual({ key: KEY, error: "Error: invalid to [email]" });
    // Console breadcrumbs keep only the text, never the logged objects.
    expect(event.breadcrumbs?.map((b) => b.data?.arguments)).toEqual([undefined]);
    // The stack trace carries source context lines (code of this spec, which
    // contains the literal address): check everything else.
    const rest: Partial<ErrorEvent> = { ...event };
    delete rest.exception;
    expect(JSON.stringify(rest)).not.toContain("empresa.com");
    expect(JSON.stringify(rest)).not.toContain("a***@");
  });
});
