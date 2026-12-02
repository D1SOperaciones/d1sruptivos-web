import { type Page } from "@playwright/test";
import { expect, isTrackingRequest, recordTrackingRequests, test } from "./fixtures";
import { caseStudies } from "../src/lib/data";
import { TEAM_PAGE_ENABLED } from "../src/lib/features";

/**
 * Security headers (next.config.ts -> src/lib/security-headers.ts) and a
 * zero-CSP-violation check on the main pages, before and after consent.
 * See docs/seguridad-headers.md.
 *
 * Run against a Report-Only build with CSP_REPORT_ONLY=true in the test
 * environment too (violations are still reported as events).
 */

const REPORT_ONLY = process.env.CSP_REPORT_ONLY === "true";
const CSP_HEADER = REPORT_ONLY ? "content-security-policy-report-only" : "content-security-policy";
const OTHER_CSP_HEADER = REPORT_ONLY ? "content-security-policy" : "content-security-policy-report-only";

const CASE_PATH = `/portafolio/${caseStudies[0].slug}`;

const ROUTES = [
  "/",
  "/cotizar",
  ...(TEAM_PAGE_ENABLED ? ["/equipo"] : []),
  CASE_PATH,
  "/aviso-de-privacidad",
  "/terminos",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
  "/opengraph-image",
  "/api/quote",
  "/ruta-que-no-existe",
] as const;

const EXPECTED_HEADERS: Record<string, string | RegExp> = {
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
  "permissions-policy": /camera=\(\).*geolocation=\(\).*microphone=\(\)/,
};

test.describe("security headers", () => {
  test.beforeEach(() => {
    test.skip(test.info().project.name !== "desktop", "headers do not depend on the viewport");
  });

  for (const path of ROUTES) {
    test(`${path} sends the security headers`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      const headers = response.headers();

      for (const [name, expected] of Object.entries(EXPECTED_HEADERS)) {
        if (typeof expected === "string") expect(headers[name], name).toBe(expected);
        else expect(headers[name], name).toMatch(expected);
      }
      expect(headers[CSP_HEADER], CSP_HEADER).toBeTruthy();
      expect(headers[OTHER_CSP_HEADER], OTHER_CSP_HEADER).toBeUndefined();
      expect(headers["x-powered-by"]).toBeUndefined();
    });
  }

  test("the CSP is strict outside script-src", async ({ request }) => {
    const csp = (await request.get("/")).headers()[CSP_HEADER] ?? "";
    const directives = new Map(
      csp.split(";").map((part) => {
        const [name, ...sources] = part.trim().split(/\s+/);
        return [name, sources] as const;
      }),
    );

    expect(directives.get("default-src")).toEqual(["'self'"]);
    expect(directives.get("object-src")).toEqual(["'none'"]);
    expect(directives.get("base-uri")).toEqual(["'self'"]);
    expect(directives.get("form-action")).toEqual(["'self'"]);
    expect(directives.get("frame-ancestors")).toEqual(["'none'"]);
    expect(directives.get("frame-src")).toEqual(["https://challenges.cloudflare.com"]);
    // Production build: no eval, no wildcard sources.
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toMatch(/\s\*(\s|;|$)/);
    expect(directives.get("script-src")).toEqual(
      expect.arrayContaining([
        "'self'",
        "https://www.googletagmanager.com",
        "https://connect.facebook.net",
        "https://challenges.cloudflare.com",
      ]),
    );
  });
});

interface Violation {
  directive: string;
  blocked: string;
  source: string;
  disposition: string;
}

declare global {
  interface Window {
    __cspViolations?: Violation[];
  }
}

/** Records CSP violations of the top document plus CSP console messages. */
async function watchCsp(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    if (window !== window.top) return; // third-party iframes have their own CSP
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.__cspViolations?.push({
        directive: event.effectiveDirective,
        blocked: event.blockedURI,
        source: `${event.sourceFile}:${event.lineNumber}`,
        disposition: event.disposition,
      });
    });
  });

  const consoleHits: string[] = [];
  const origin = new URL(test.info().project.use.baseURL ?? "http://localhost").origin;
  page.on("console", (message) => {
    const text = message.text();
    if (!/Content.Security.Policy/i.test(text)) return;
    // Messages logged inside the Turnstile iframe are about Cloudflare's own CSP.
    const url = message.location().url;
    if (url && !url.startsWith(origin)) return;
    consoleHits.push(`console: ${text}`);
  });

  // Call before each navigation: returns the current document's violations
  // plus the CSP console messages seen since the previous call.
  return async () => {
    const events = await page.evaluate(() => window.__cspViolations ?? []);
    const drained = consoleHits.splice(0, consoleHits.length);
    return [
      ...events.map((v) => `${v.disposition} ${v.directive} blocked=${v.blocked} at ${v.source}`),
      ...drained,
    ];
  };
}

/**
 * Stubs gtag.js / fbevents.js with scripts that exercise the same endpoints
 * the real libraries use (collect beacons, pixel image, per-pixel config),
 * so the CSP is tested against them without contacting Google or Meta.
 */
const GTAG_STUB = `
  fetch("https://region1.google-analytics.com/g/collect?v=2&tid=G-E2ETEST000", { method: "POST", mode: "no-cors", keepalive: true });
  navigator.sendBeacon("https://www.google-analytics.com/g/collect?v=2&tid=G-E2ETEST000");
  new Image().src = "https://www.googletagmanager.com/td?id=G-E2ETEST000";
`;
const FBEVENTS_STUB = `
  (function () {
    var s = document.createElement("script");
    s.src = "https://connect.facebook.net/signals/config/100000000000001?v=2.9.0";
    document.head.appendChild(s);
    new Image().src = "https://www.facebook.com/tr/?id=100000000000001&ev=PageView&noscript=1";
    fetch("https://www.facebook.com/tr/", { method: "POST", mode: "no-cors", keepalive: true });
  })();
`;

async function stubVendorsExercisingCsp(page: Page): Promise<void> {
  await page.route(
    (url) => isTrackingRequest(url.href),
    (route) => {
      const url = route.request().url();
      const body = url.includes("/gtag/js")
        ? GTAG_STUB
        : url.includes("/fbevents.js")
          ? FBEVENTS_STUB
          : "/* e2e stub */";
      return route.fulfill({ status: 200, contentType: "application/javascript", body });
    },
  );
}

/**
 * Waits for the REAL Turnstile widget (Cloudflare test sitekey, needs
 * network) to load its iframe and issue a token. The iframe lives in a
 * closed shadow root, so it is found through page.frames().
 */
async function expectTurnstileRendered(page: Page): Promise<void> {
  await expect
    .poll(() => page.frames().some((f) => f.url().startsWith("https://challenges.cloudflare.com/")), {
      timeout: 20_000,
    })
    .toBe(true);
  await expect(page.locator("form")).toHaveAttribute("data-verification", "ready", {
    timeout: 20_000,
  });
}

test.describe("CSP: zero violations", () => {
  test.use({ consent: null });

  test("the watcher detects a violation (control)", async ({ page }) => {
    test.skip(test.info().project.name !== "desktop", "harness check runs once");
    const violations = await watchCsp(page);
    await page.route("https://csp-control.invalid/**", (route) => route.abort());
    await page.goto("/terminos");
    await page.evaluate(() => {
      new Image().src = "https://csp-control.invalid/pixel.png";
    });
    await expect.poll(async () => (await violations()).join("\n")).toContain("img-src");
  });

  test("without consent: /, /cotizar (real Turnstile test widget) and a case", async ({ page }) => {
    const violations = await watchCsp(page);
    const tracking = recordTrackingRequests(page);
    const found: string[] = [];

    await page.goto("/");
    await expect(page.getByTestId("consent-banner")).toBeVisible();
    // The inline Consent Mode script still runs.
    expect(await page.evaluate(() => typeof window.gtag)).toBe("function");
    found.push(...(await violations()));

    await page.goto("/cotizar");
    await expectTurnstileRendered(page);
    found.push(...(await violations()));

    await page.goto(CASE_PATH);
    await expect(page.locator("h1")).toBeVisible();
    found.push(...(await violations()));

    expect(found).toEqual([]);
    expect(tracking).toEqual([]);
  });

  test("after 'Aceptar todo': GA4 + Meta Pixel endpoints and Turnstile", async ({ page }) => {
    const violations = await watchCsp(page);
    await stubVendorsExercisingCsp(page);
    const tracking = recordTrackingRequests(page);
    const found: string[] = [];

    await page.goto("/");
    await page.getByTestId("consent-banner").getByRole("button", { name: "Aceptar todo" }).click();
    // Every endpoint below was allowed by the CSP (blocked ones never leave the page).
    await expect
      .poll(() => tracking.filter((u) => /region1\.google-analytics\.com\/g\/collect/.test(u)).length)
      .toBeGreaterThan(0);
    await expect
      .poll(() => tracking.filter((u) => /www\.facebook\.com\/tr\/\?id=/.test(u)).length)
      .toBeGreaterThan(0);
    await expect
      .poll(() => tracking.filter((u) => /connect\.facebook\.net\/signals\/config\//.test(u)).length)
      .toBeGreaterThan(0);
    found.push(...(await violations()));

    await page.goto("/cotizar");
    await expectTurnstileRendered(page);
    found.push(...(await violations()));

    await page.goto(CASE_PATH);
    await expect(page.locator("h1")).toBeVisible();
    found.push(...(await violations()));

    expect(found).toEqual([]);
  });
});
