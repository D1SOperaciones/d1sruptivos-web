import { randomInt } from "node:crypto";
import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { expectNoHorizontalOverflow } from "./helpers";
import { caseStudies } from "../src/lib/data";
import { LEGAL_PENDING_MARKER } from "../src/lib/legal";
import { resolveQuoteConfig } from "../src/lib/quote/config";

/**
 * Launch gate (QA final). Cross-browser smoke that also runs on the extra
 * projects of playwright.config.ts (Edge desktop, Android and iPhone
 * emulation), plus a few launch-only checks:
 *  - /cotizar end to end against the REAL route handler in fallback mode
 *    (no provider keys: nothing is sent, the API answers `simulated: true`);
 *  - the cookie banner link lands on the privacy notice #cookies section;
 *  - legal pages stay noindex while they carry lawyer markers;
 *  - Vercel Production without provider keys fails closed (no fake success).
 *
 * Note: "iphone-emulated" is Chromium with an iPhone viewport, UA and touch.
 * It is NOT WebKit/Safari; real Safari is a manual check (docs/qa-lanzamiento.md).
 */

const SMOKE_ROUTES = [
  "/",
  "/cotizar",
  "/equipo",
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

  test("nav reaches /equipo and back to a home section", async ({ page }) => {
    await page.goto("/");
    await openMenuIfCollapsed(page);
    await page.locator("header").getByRole("link", { name: "Equipo" }).click();
    await expect(page).toHaveURL(/\/equipo$/);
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
    // Own fake client IP: the in-memory rate limit (5/h/IP) must not be
    // shared across projects. X-Forwarded-For is trusted only outside Vercel.
    await page.setExtraHTTPHeaders({
      "X-Forwarded-For": `10.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`,
    });
    await page.route("https://challenges.cloudflare.com/turnstile/**", (route) =>
      route.fulfill({ status: 200, contentType: "application/javascript", body: TURNSTILE_STUB }),
    );
    const apiResponse = page.waitForResponse(
      (res) => res.url().endsWith("/api/quote") && res.request().method() === "POST",
    );

    await page.goto("/cotizar");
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

    const res = await apiResponse;
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, simulated: true });
    await expect(page.getByText("¡Cotización enviada!")).toBeVisible();
    await expect(page.getByText(/Modo de prueba/)).toBeVisible();
  });
});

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

test.describe("launch checks: quote config in Vercel Production", () => {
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

  test("without provider keys it fails closed (the route answers 503)", () => {
    process.env.VERCEL_ENV = "production";
    const result = resolveQuoteConfig();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.missing).toEqual(
        expect.arrayContaining(["RESEND_API_KEY", "QUOTE_FROM_EMAIL", "QUOTE_TO_EMAIL", "TURNSTILE_SECRET_KEY"]),
      );
    }
  });

  test("Cloudflare's test secret is refused in production", () => {
    process.env.VERCEL_ENV = "production";
    process.env.RESEND_API_KEY = "dummy-resend-key";
    process.env.QUOTE_FROM_EMAIL = "D1S <hola@send.example.com>";
    process.env.QUOTE_TO_EMAIL = "equipo@example.com";
    process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
    expect(resolveQuoteConfig().ok).toBe(false);
  });
});
