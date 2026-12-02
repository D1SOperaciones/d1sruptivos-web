import { type Page } from "@playwright/test";
import { expect, recordTrackingRequests, stubTrackingScripts, test } from "./fixtures";
import { fillQuoteForm, mockQuoteBackend, TEST_VISITOR } from "./quote-helpers";
import { budgetRanges } from "../src/lib/data";

// Injected by playwright.config.ts (webServer.env) into the E2E build.
const PIXEL_ID = "100000000000001";
const FBEVENTS_URL = "https://connect.facebook.net/en_US/fbevents.js";

/** Calls queued in the fbq stub (fbevents.js is replaced by an empty stub). */
async function fbqCalls(page: Page): Promise<unknown[][] | null> {
  return page.evaluate(() =>
    window.fbq ? window.fbq.queue.map((call) => Array.from(call as ArrayLike<unknown>)) : null,
  );
}

async function pageViews(page: Page): Promise<number> {
  const calls = (await fbqCalls(page)) ?? [];
  return calls.filter((c) => c[0] === "track" && c[1] === "PageView").length;
}

function isMetaRequest(url: string): boolean {
  return /connect\.facebook\.net|facebook\.com\/tr/.test(url);
}

test.describe("Meta Pixel: without marketing consent", () => {
  test.use({ consent: "analytics" });

  test("never loads, even after a successful quote", async ({ page }) => {
    await stubTrackingScripts(page);
    const requests = recordTrackingRequests(page);
    await mockQuoteBackend(page);
    await page.goto("/cotizar");
    await fillQuoteForm(page, budgetRanges[0]);
    await page.locator("form button[type='submit']").click();
    await expect(page.getByRole("status")).toContainText("Cotización enviada");

    expect(requests.filter(isMetaRequest)).toEqual([]);
    expect(await fbqCalls(page)).toBeNull();
  });
});

test.describe("Meta Pixel: first visit", () => {
  test.use({ consent: null });

  test("PageView only after the visitor accepts marketing", async ({ page }) => {
    await stubTrackingScripts(page);
    const requests = recordTrackingRequests(page);
    await page.goto("/");
    await page.waitForLoadState("load");
    await page.waitForTimeout(1000);
    expect(requests.filter(isMetaRequest)).toEqual([]);
    expect(await fbqCalls(page)).toBeNull();

    const loaded = page.waitForRequest(FBEVENTS_URL);
    await page
      .getByRole("region", { name: "Tu privacidad" })
      .getByRole("button", { name: "Aceptar todo" })
      .click();
    await loaded;
    expect(await fbqCalls(page)).toEqual([
      ["consent", "grant"],
      ["set", "autoConfig", false, PIXEL_ID],
      ["init", PIXEL_ID],
      ["track", "PageView"],
    ]);
  });
});

test.describe("Meta Pixel: with marketing consent", () => {
  test.use({ consent: "marketing" });

  test.beforeEach(async ({ page }) => {
    await stubTrackingScripts(page);
  });

  test("PageView on load and on App Router navigations", async ({ page }) => {
    const loaded = page.waitForRequest(FBEVENTS_URL);
    await page.goto("/");
    await loaded;
    await expect.poll(() => pageViews(page)).toBe(1);

    const width = page.viewportSize()?.width ?? 1280;
    if (width < 768) await page.getByRole("button", { name: "Abrir menú" }).click();
    await page.locator("header").getByRole("link", { name: "Cotiza tu proyecto" }).click();
    await expect(page).toHaveURL(/\/cotizar$/);
    await expect.poll(() => pageViews(page)).toBe(2);

    await page.locator("footer").getByRole("link", { name: "Términos de uso", exact: true }).click();
    await expect(page).toHaveURL(/\/terminos$/);
    await expect.poll(() => pageViews(page)).toBe(3);
  });

  test("Lead uses the /api/quote idempotency key as eventID", async ({ page }) => {
    const quote = await mockQuoteBackend(page);
    await page.goto("/cotizar");
    await fillQuoteForm(page, budgetRanges[3]);
    await page.locator("form button[type='submit']").click();
    await expect(page.getByRole("status")).toContainText("Cotización enviada");

    expect(quote.bodies).toHaveLength(1);
    const key = quote.bodies[0].idempotencyKey;
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

    const calls = (await fbqCalls(page)) ?? [];
    const leads = calls.filter((c) => c[0] === "track" && c[1] === "Lead");
    expect(leads).toEqual([["track", "Lead", {}, { eventID: key }]]);

    const serialized = JSON.stringify(calls);
    for (const value of Object.values(TEST_VISITOR)) {
      expect(serialized, `personal data leaked to fbq: ${value}`).not.toContain(value);
    }
  });

  test("no Lead when the quote fails", async ({ page }) => {
    await mockQuoteBackend(page, { status: 429, body: { ok: false, error: "rate_limited" } });
    await page.goto("/cotizar");
    await fillQuoteForm(page, budgetRanges[0]);
    await page.locator("form button[type='submit']").click();
    await expect(page.locator("form").getByRole("alert")).toBeVisible();
    const calls = (await fbqCalls(page)) ?? [];
    expect(calls.filter((c) => c[1] === "Lead")).toEqual([]);
  });

  test("WhatsApp floating button click sends Contact", async ({ page }) => {
    await page.context().route("https://wa.me/**", (route) => route.fulfill({ body: "ok" }));
    await page.goto("/");
    const popup = page.waitForEvent("popup");
    await page.getByRole("link", { name: "Escríbenos por WhatsApp" }).click();
    await (await popup).close();
    const calls = (await fbqCalls(page)) ?? [];
    expect(calls.filter((c) => c[0] === "track" && c[1] === "Contact")).toHaveLength(1);
  });

  test("withdrawing marketing consent revokes the Pixel", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => pageViews(page)).toBe(1);
    await page.locator("footer").getByRole("button", { name: "Preferencias de cookies" }).click();
    const prefs = page.getByRole("region", { name: "Preferencias de cookies" });
    await prefs.getByRole("checkbox", { name: /Marketing/ }).uncheck();
    await prefs.getByRole("button", { name: "Guardar preferencias" }).click();

    const calls = (await fbqCalls(page)) ?? [];
    expect(calls.at(-1)).toEqual(["consent", "revoke"]);

    await page.locator("footer").getByRole("link", { name: "Cotizar", exact: true }).click();
    await expect(page).toHaveURL(/\/cotizar$/);
    expect(await pageViews(page)).toBe(1);
  });
});
