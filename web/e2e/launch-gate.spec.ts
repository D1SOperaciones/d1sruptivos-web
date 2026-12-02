import { randomInt } from "node:crypto";
import { type Page, type Response } from "@playwright/test";
import { expect, test } from "./fixtures";
import { expectNoHorizontalOverflow } from "./helpers";
import { caseStudies } from "../src/lib/data";
import { LEGAL_PENDING_MARKER } from "../src/lib/legal";
import { resolveQuoteConfig } from "../src/lib/quote/config";
import { TEAM_PAGE_ENABLED } from "../src/lib/features";

/**
 * Launch gate (QA final). Cross-browser smoke that also runs on the extra
 * projects of playwright.config.ts (Edge desktop, Android and iPhone
 * emulation), plus a few launch-only checks:
 *  - /cotizar end to end against the REAL route handler in fallback mode
 *    (no provider keys: nothing is sent, the API answers `simulated: true`);
 *  - first-touch UTM attribution captured on any page (AttributionTracker in
 *    the root layout) is what /cotizar sends;
 *  - the cookie banner link lands on the privacy notice #cookies section;
 *  - legal pages stay noindex while they carry lawyer markers;
 *  - a deployed server (APP_ENV production / staging) without a GHL / SMTP
 *    channel or a real Turnstile secret fails closed (no fake success).
 *
 * Note: "iphone-emulated" is Chromium with an iPhone viewport, UA and touch.
 * It is NOT WebKit/Safari; real Safari is a manual check (docs/qa-lanzamiento.md).
 */

const SMOKE_ROUTES = [
  "/",
  "/cotizar",
  ...(TEAM_PAGE_ENABLED ? ["/equipo"] : []),
  "/aviso-de-privacidad",
  "/terminos",
  ...caseStudies.map((project) => `/portafolio/${project.slug}`),
];

/** Dummy token accepted by Cloudflare's official always-pass TEST secret. */
const TURNSTILE_TEST_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

/** Turnstile stub that issues Cloudflare's dummy token (the server still verifies it). */
const TURNSTILE_STUB = `
  (function () {
    var seq = 0;
    window.turnstile = {
      render: function (el, opts) {
        var id = "w" + (++seq);
        setTimeout(function () { opts.callback && opts.callback(${JSON.stringify(TURNSTILE_TEST_TOKEN)}); }, 30);
        return id;
      },
      reset: function () {},
      remove: function () {},
    };
  })();
`;

function isDesktopProject(): boolean {
  return test.info().project.name === "desktop";
}

async function openMenuIfCollapsed(page: Page): Promise<void> {
  const width = page.viewportSize()?.width ?? 1280;
  if (width < 768) await page.getByRole("button", { name: "Abrir menú" }).click();
}

test.describe("launch smoke (every browser project)", () => {
  for (const route of SMOKE_ROUTES) {
    test(`${route}: 200, one h1, header/footer, no horizontal overflow`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const response = await page.goto(route);
      expect(response?.status(), route).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("header").first()).toBeVisible();
      await expect(page.locator("footer").first()).toBeAttached();
      await page.waitForLoadState("load");
      await expectNoHorizontalOverflow(page);
      expect(errors, `uncaught page errors on ${route}`).toEqual([]);
    });
  }

  test("nav reaches /cotizar from the home page", async ({ page }) => {
    await page.goto("/");
    await openMenuIfCollapsed(page);
    await page.locator("header").getByRole("link", { name: "Cotiza tu proyecto" }).click();
    await expect(page).toHaveURL(/\/cotizar$/);
  });

  test("unknown URL returns the branded 404", async ({ page }) => {
    const response = await page.goto("/qa-ruta-inexistente");
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Esta página se salió del plan")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("WhatsApp floating button is visible and points to wa.me", async ({ page }) => {
    await page.goto("/");
    const button = page.getByRole("link", { name: "Escríbenos por WhatsApp" });
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=/);
  });

  test("/cotizar end to end against the real API (fallback mode, nothing is sent)", async ({
    page,
  }) => {
    await prepareRealQuoteSubmission(page);
    await page.goto("/cotizar");
    const res = await fillAndSubmitQuote(page);

    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, simulated: true });
    await expect(page.getByText("¡Cotización enviada!")).toBeVisible();
    await expect(page.getByText(/Modo de prueba/)).toBeVisible();
  });

  test("first-touch UTMs captured on another page reach /api/quote (global AttributionTracker)", async ({
    page,
  }) => {
    await prepareRealQuoteSubmission(page);
    // Lands on a case study (not /cotizar) with UTMs, a click id and an
    // unrelated parameter that must never be read.
    await page.goto(
      "/portafolio/comexi?utm_source=qa-launch&utm_medium=cpc&utm_campaign=fase-6&gclid=qa-gclid-1&email=leak%40example.com",
    );
    // The tracker runs after hydration, which can finish after "load".
    await expect
      .poll(() => page.evaluate(() => window.sessionStorage.getItem("d1s_first_touch")))
      .toContain("qa-launch");
    // Then browses inside the site before quoting: the first touch must win.
    await page.goto("/?utm_source=second-touch");
    await page.goto("/cotizar");
    const res = await fillAndSubmitQuote(page);

    expect(res.status()).toBe(200);
    const body = res.request().postDataJSON() as { attribution?: Record<string, string> };
    expect(body.attribution).toMatchObject({
      utmSource: "qa-launch",
      utmMedium: "cpc",
      utmCampaign: "fase-6",
      gclid: "qa-gclid-1",
      landingPage: "/portafolio/comexi",
    });
    expect(JSON.stringify(body.attribution)).not.toContain("leak");
  });
});

/**
 * Real-API submission setup: own fake client IP (the in-memory rate limit,
 * 5/h/IP, must not be shared across tests; the server trusts the right-most
 * X-Forwarded-For entry, TRUSTED_PROXY_HOPS defaults to 1) and a Turnstile
 * stub that issues Cloudflare's dummy token.
 */
async function prepareRealQuoteSubmission(page: Page): Promise<void> {
  await page.setExtraHTTPHeaders({
    "X-Forwarded-For": `10.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`,
  });
  await page.route("https://challenges.cloudflare.com/turnstile/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/javascript", body: TURNSTILE_STUB }),
  );
}

/** Fills the /cotizar form (already open) and returns the POST /api/quote response. */
async function fillAndSubmitQuote(page: Page): Promise<Response> {
  const apiResponse = page.waitForResponse(
    (res) => res.url().endsWith("/api/quote") && res.request().method() === "POST",
  );
  const textInputs = page.locator("form input[type='text']");
  await textInputs.nth(0).fill("Prueba QA Lanzamiento");
  await textInputs.nth(1).fill("Empresa QA");
  await page.locator("form input[type='email']").fill("qa-lanzamiento@example.com");
  await page.locator("form input[type='tel']").fill("+52 81 0000 0000");
  await page.locator("form fieldset label").first().locator("input[type='checkbox']").check();
  await page.locator("form textarea").fill("Prueba automatizada del gate de lanzamiento.");
  await expect(page.locator("form")).toHaveAttribute("data-verification", "ready");
  // The server rejects submissions faster than QUOTE_MIN_FILL_MS (3 s).
  await page.waitForTimeout(3200);
  await page.locator("form button[type='submit']").click();
  return apiResponse;
}

test.describe("launch checks: consent and legal (desktop only)", () => {
  test.beforeEach(() => {
    test.skip(!isDesktopProject(), "viewport-independent checks");
  });

  test.describe("first visit", () => {
    test.use({ consent: null });

    test("banner privacy link lands on the #cookies section of the notice", async ({ page }) => {
      await page.goto("/");
      const banner = page.getByRole("region", { name: /Tu privacidad/ });
      await banner.getByRole("link", { name: "Aviso de privacidad" }).click();
      await expect(page).toHaveURL(/\/aviso-de-privacidad#cookies$/);
      const section = page.locator('[id="cookies"]');
      await expect(section).toHaveCount(1);
      await expect(section).toBeInViewport();
    });
  });

  for (const path of ["/aviso-de-privacidad", "/terminos"]) {
    test(`${path} is noindex while it has lawyer markers`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      const html = await page.content();
      if (html.includes(LEGAL_PENDING_MARKER)) {
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      }
    });
  }

  test("footer links to both legal pages", async ({ page }) => {
    await page.goto("/");
    const footer = page.locator("footer");
    await expect(footer.locator("a[href='/aviso-de-privacidad']")).toHaveCount(1);
    await expect(footer.locator("a[href='/terminos']")).toHaveCount(1);
  });
});

test.describe("launch checks: quote config on a deployed server (Hostinger, APP_ENV)", () => {
  const KEYS = [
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
    test.skip(!isDesktopProject(), "unit check, runs once");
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

  for (const appEnv of ["production", "staging"] as const) {
    test(`APP_ENV=${appEnv} without channels nor Turnstile fails closed (the route answers 503)`, () => {
      process.env.APP_ENV = appEnv;
      const result = resolveQuoteConfig();
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.missing.join(" | ")).toContain("no delivery channel");
        expect(result.missing).toContain("TURNSTILE_SECRET_KEY");
      }
    });
  }

  test("Cloudflare's test secret is refused in production even with a GHL channel", () => {
    process.env.APP_ENV = "production";
    process.env.GHL_WEBHOOK_URL = "https://services.leadconnectorhq.com/hooks/qa/webhook-trigger/qa";
    process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
    expect(resolveQuoteConfig().ok).toBe(false);
  });

  test("webhook only + real Turnstile secret is accepted, warning that there is no SMTP backup", () => {
    process.env.APP_ENV = "production";
    process.env.GHL_WEBHOOK_URL = "https://services.leadconnectorhq.com/hooks/qa/webhook-trigger/qa";
    process.env.TURNSTILE_SECRET_KEY = "0x4AAAAAAAqa-launch-gate-not-a-real-secret";
    const result = resolveQuoteConfig();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.strict).toBe(true);
      expect(result.config.turnstileTestMode).toBe(false);
      expect(result.warnings.join(" | ")).toContain("SMTP backup not configured");
    }
  });
});
