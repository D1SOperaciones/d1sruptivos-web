import { type Page } from "@playwright/test";
import {
  expect,
  readDataLayer,
  recordTrackingRequests,
  stubTrackingScripts,
  test,
} from "./fixtures";
import { fillQuoteForm, mockQuoteBackend, TEST_VISITOR } from "./quote-helpers";
import { budgetRanges, caseStudies } from "../src/lib/data";

// Injected by playwright.config.ts (webServer.env) into the E2E build.
const GA_ID = "G-E2ETEST000";
const GTAG_URL = /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-E2ETEST000$/;

type GtagEvent = [name: string, params: Record<string, unknown>];

async function gaEvents(page: Page): Promise<GtagEvent[]> {
  return (await readDataLayer(page))
    .filter((entry) => entry[0] === "event")
    .map((entry) => [entry[1] as string, entry[2] as Record<string, unknown>]);
}

/** Lets mailto:/tel: clicks reach our listener without leaving the page. */
async function neutralizeExternalLinks(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.addEventListener("click", (e) => {
      const el = e.target instanceof Element ? e.target.closest("a[href]") : null;
      const href = el?.getAttribute("href") ?? "";
      if (href.startsWith("mailto:") || href.startsWith("tel:")) e.preventDefault();
    });
  });
}

/** Adds a declarative WhatsApp link (stand-in for the floating button). */
async function injectWhatsAppLink(page: Page): Promise<void> {
  await page.evaluate(() => {
    const a = document.createElement("a");
    a.href = "#whatsapp-e2e";
    a.textContent = "WhatsApp E2E";
    a.dataset.analyticsEvent = "click_whatsapp";
    a.dataset.analyticsLocation = "floating_button";
    a.style.cssText = "position:fixed;top:120px;left:8px;z-index:70;background:#000;padding:8px";
    document.body.appendChild(a);
  });
}

async function triggerAllLinkEvents(page: Page): Promise<void> {
  await page.goto("/");
  await neutralizeExternalLinks(page);
  await injectWhatsAppLink(page);
  await page.getByRole("link", { name: "WhatsApp E2E" }).click();
  const footer = page.locator("footer");
  await footer.locator("a[href^='mailto:']").click();
  await footer.locator("a[href^='tel:']").click();
}

test.describe("GA4: without analytics consent", () => {
  test.use({ consent: "marketing" });

  test("no gtag.js and no events, even after every tracked interaction", async ({ page }) => {
    await stubTrackingScripts(page);
    const requests = recordTrackingRequests(page);
    await triggerAllLinkEvents(page);
    expect(await gaEvents(page)).toEqual([]);
    await page.goto("/");
    await page.locator("#portafolio a[href^='/portafolio/']").first().click();
    await expect(page).toHaveURL(/\/portafolio\//);
    expect(await gaEvents(page)).toEqual([]);

    await mockQuoteBackend(page);
    await page.goto("/cotizar");
    await fillQuoteForm(page, budgetRanges[1]);
    await page.locator("form button[type='submit']").click();
    await expect(page.getByRole("status")).toContainText("Cotización enviada");
    expect(await gaEvents(page)).toEqual([]);

    expect(requests.filter((url) => /google/.test(url))).toEqual([]);
  });
});

test.describe("GA4: first visit", () => {
  test.use({ consent: null });

  test("loads gtag.js only after the visitor accepts", async ({ page }) => {
    await stubTrackingScripts(page);
    const requests = recordTrackingRequests(page);
    await page.goto("/");
    await page.waitForLoadState("load");
    await page.waitForTimeout(1000);
    expect(requests).toEqual([]);

    const gtagLoaded = page.waitForRequest(GTAG_URL);
    await page
      .getByRole("region", { name: "Tu privacidad" })
      .getByRole("button", { name: "Aceptar todo" })
      .click();
    await gtagLoaded;

    const dataLayer = await readDataLayer(page);
    const consentUpdate = dataLayer.findIndex((e) => e[0] === "consent" && e[1] === "update");
    const config = dataLayer.findIndex((e) => e[0] === "config" && e[1] === GA_ID);
    expect(consentUpdate).toBeGreaterThan(0);
    expect(config).toBeGreaterThan(consentUpdate);
  });
});

test.describe("GA4: with analytics consent", () => {
  test.use({ consent: "analytics" });

  test.beforeEach(async ({ page }) => {
    await stubTrackingScripts(page);
  });

  test("gtag.js loads with the env Measurement ID", async ({ page }) => {
    const gtagLoaded = page.waitForRequest(GTAG_URL);
    await page.goto("/");
    await gtagLoaded;
    const dataLayer = await readDataLayer(page);
    expect(dataLayer).toContainEqual(["js", "Date"]);
    expect(dataLayer).toContainEqual(["config", GA_ID]);
  });

  test("click_whatsapp and click_contact carry method and location", async ({ page }) => {
    await triggerAllLinkEvents(page);
    const events = await gaEvents(page);
    expect(events).toContainEqual(["click_whatsapp", { location: "floating_button" }]);
    expect(events).toContainEqual(["click_contact", { method: "email", location: "footer" }]);
    expect(events).toContainEqual(["click_contact", { method: "phone", location: "footer" }]);
  });

  test("view_case from the portfolio grid carries the slug", async ({ page }) => {
    await page.goto("/");
    const card = page.locator("#portafolio a[href^='/portafolio/']").first();
    const slug = (await card.getAttribute("href"))!.split("/").pop()!;
    await card.click();
    await expect(page).toHaveURL(new RegExp(`/portafolio/${slug}$`));
    expect(await gaEvents(page)).toContainEqual([
      "view_case",
      { case_slug: slug, location: "portafolio" },
    ]);
  });

  test("view_case from the client marquee carries the slug", async ({ page }) => {
    const slug = caseStudies.find((c) => c.logo)!.slug;
    await page.goto("/");
    // The marquee never stops moving: dispatch the click instead of aiming at it.
    await page
      .locator(`[data-analytics-location='client_marquee'] a[href='/portafolio/${slug}']`)
      .first()
      .dispatchEvent("click");
    await expect(page).toHaveURL(new RegExp(`/portafolio/${slug}$`));
    expect(await gaEvents(page)).toContainEqual([
      "view_case",
      { case_slug: slug, location: "client_marquee" },
    ]);
  });

  test("generate_lead fires once after a successful quote, without personal data", async ({ page }) => {
    const quote = await mockQuoteBackend(page);
    await page.goto("/cotizar");
    const budget = budgetRanges[2];
    const service = await fillQuoteForm(page, budget);
    expect((await gaEvents(page)).map(([name]) => name)).not.toContain("generate_lead");

    await page.locator("form button[type='submit']").click();
    await expect(page.getByRole("status")).toContainText("Cotización enviada");
    expect(quote.bodies).toHaveLength(1);

    const leads = (await gaEvents(page)).filter(([name]) => name === "generate_lead");
    expect(leads).toEqual([["generate_lead", { services: service, budget }]]);

    const serialized = JSON.stringify(await readDataLayer(page));
    for (const value of Object.values(TEST_VISITOR)) {
      expect(serialized, `personal data leaked to dataLayer: ${value}`).not.toContain(value);
    }
  });

  test("generate_lead does not fire when the quote fails", async ({ page }) => {
    await mockQuoteBackend(page, { status: 503, body: { ok: false, error: "unavailable" } });
    await page.goto("/cotizar");
    await fillQuoteForm(page, budgetRanges[0]);
    await page.locator("form button[type='submit']").click();
    await expect(page.locator("form").getByRole("alert")).toBeVisible();
    expect((await gaEvents(page)).map(([name]) => name)).not.toContain("generate_lead");
  });

  test("withdrawing analytics consent stops events", async ({ page }) => {
    await page.goto("/");
    await page.locator("footer").getByRole("button", { name: "Preferencias de cookies" }).click();
    const prefs = page.getByRole("region", { name: "Preferencias de cookies" });
    await prefs.getByRole("checkbox", { name: /Analítica/ }).uncheck();
    await prefs.getByRole("button", { name: "Guardar preferencias" }).click();

    expect(await page.evaluate((id) => window[`ga-disable-${id}`], GA_ID)).toBe(true);
    // Same session (no reload): later clicks are not sent.
    await neutralizeExternalLinks(page);
    await page.locator("footer a[href^='mailto:']").click();
    expect(await gaEvents(page)).toEqual([]);
  });
});
