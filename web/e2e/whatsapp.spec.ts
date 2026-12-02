import { type Locator, type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { expectNoHorizontalOverflow } from "./helpers";
import { TEAM_PAGE_ENABLED } from "../src/lib/features";

// Keep in sync with web/src/lib/contact.ts (WHATSAPP_NUMBER / messages).
const WHATSAPP_NUMBER = "528135767473";
const DEFAULT_MESSAGE = "Hola D1SRUPTIVOS, quiero información para cotizar un proyecto.";
const CASE_SLUG = "sunflower-garden";
const CASE_MESSAGE =
  "Hola D1SRUPTIVOS, vi el caso de Sunflower Garden y quiero información para cotizar un proyecto.";

const pages: { path: string; message: string }[] = [
  { path: "/", message: DEFAULT_MESSAGE },
  { path: "/cotizar", message: DEFAULT_MESSAGE },
  ...(TEAM_PAGE_ENABLED ? [{ path: "/equipo", message: DEFAULT_MESSAGE }] : []),
  { path: `/portafolio/${CASE_SLUG}`, message: CASE_MESSAGE },
];

function whatsappButton(page: Page): Locator {
  return page.getByRole("link", { name: "Escríbenos por WhatsApp" });
}

test.describe("floating WhatsApp button", () => {
  for (const { path, message } of pages) {
    test(`${path}: visible, accessible, correct wa.me link, no overflow`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);

      const button = whatsappButton(page);
      await expect(button).toHaveCount(1);
      await expect(button).toBeVisible();
      await expect(button).toHaveAttribute("target", "_blank");
      await expect(button).toHaveAttribute("rel", "noopener noreferrer");

      const href = await button.getAttribute("href");
      expect(href).not.toBeNull();
      const url = new URL(href!);
      expect(url.origin).toBe("https://wa.me");
      expect(url.pathname).toBe(`/${WHATSAPP_NUMBER}`);
      expect(url.searchParams.get("text")).toBe(message);
      // The raw href must be percent-encoded (no literal spaces or accents).
      expect(href).toBe(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`);

      // Touch target >= 48x48.
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(48);
      expect(box!.height).toBeGreaterThanOrEqual(48);

      await page.waitForLoadState("load");
      await expectNoHorizontalOverflow(page);
    });
  }

  test("click opens wa.me in a new tab", async ({ page, context }) => {
    // Never hit the real wa.me: answer it locally.
    await context.route("https://wa.me/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<title>wa.me stub</title>" }),
    );
    await page.goto("/");
    const button = whatsappButton(page);
    const href = await button.getAttribute("href");

    const [popup] = await Promise.all([page.waitForEvent("popup"), button.click()]);
    await popup.waitForLoadState();
    expect(popup.url()).toBe(href);
    expect(page.url()).toMatch(/\/$/);
  });
});

test.describe("floating WhatsApp button does not cover CTAs at 375x812", () => {
  test.skip(({ isMobile }) => !isMobile, "overlap is checked on the 375px mobile project");

  /** True when the WhatsApp button is hidden or does not intersect `target`. */
  async function notCovering(page: Page, target: Locator): Promise<boolean> {
    // Located by test id, not by role: once hidden (visibility: hidden) the
    // link leaves the accessibility tree and a role locator would wait forever.
    const button = page.getByTestId("whatsapp-button");
    if (!(await button.isVisible())) return true;
    const [b, t] = await Promise.all([
      button.boundingBox({ timeout: 1_000 }),
      target.boundingBox({ timeout: 1_000 }),
    ]);
    if (!b || !t) return true;
    const intersects =
      b.x < t.x + t.width && b.x + b.width > t.x && b.y < t.y + t.height && b.y + b.height > t.y;
    return !intersects;
  }

  /** Scrolls so `target` sits at several heights of the viewport and checks each. */
  async function expectNeverCovered(page: Page, target: Locator, label: string): Promise<void> {
    await target.scrollIntoViewIfNeeded();
    const viewportHeight = page.viewportSize()!.height;
    for (const fraction of [0, 0.25, 0.5, 0.75, 0.85, 0.92, 1]) {
      await target.evaluate((el, f) => {
        const rect = el.getBoundingClientRect();
        const desiredTop = f * window.innerHeight - rect.height;
        window.scrollBy(0, rect.top - desiredTop);
      }, fraction);
      await expect
        .poll(() => notCovering(page, target), {
          message: `${label} covered by the WhatsApp button at ${fraction * viewportHeight}px`,
          timeout: 3_000,
        })
        .toBe(true);
    }
  }

  test("does not cover the Hero main CTA", async ({ page }) => {
    await page.goto("/");
    const cta = page.locator("section").first().getByRole("link", { name: /Cotiza tu proyecto/ });
    await expect(cta).toBeVisible();
    await expectNeverCovered(page, cta, "Hero CTA");
  });

  test("does not cover the CtaFinal button", async ({ page }) => {
    await page.goto("/");
    const cta = page.locator("main").getByRole("link", { name: "Comenzar proyecto" });
    await expectNeverCovered(page, cta, "CtaFinal");
  });

  test("does not cover the footer legal links at the end of the page", async ({ page }) => {
    await page.goto("/");
    const terms = page.locator("footer").getByRole("link", { name: "Términos de uso" });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => notCovering(page, terms), { timeout: 3_000 }).toBe(true);
  });

  test("does not cover the /cotizar submit button", async ({ page }) => {
    await page.goto("/cotizar");
    const submit = page.locator("form button[type='submit']");
    await expect(submit).toBeVisible();
    await expectNeverCovered(page, submit, "/cotizar submit");
  });

  test("hides while the full-width submit is under it and comes back after", async ({ page }) => {
    await page.goto("/cotizar");
    const submit = page.locator("form button[type='submit']");
    await submit.scrollIntoViewIfNeeded();
    // Put the submit's bottom edge right at the bottom of the viewport, where
    // the floating button lives.
    await submit.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      window.scrollBy(0, rect.bottom - (window.innerHeight - 24));
    });
    const button = page.getByTestId("whatsapp-button");
    await expect(button).toHaveCount(1);
    await expect(button).toBeHidden();

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(whatsappButton(page)).toBeVisible();
  });
});

test.describe("floating WhatsApp button with the consent banner open", () => {
  test.use({ consent: null });

  test("sits above the first-visit consent banner, never behind it", async ({ page }) => {
    await page.goto("/");
    const banner = page.locator("[aria-labelledby]").filter({ hasText: /cookies/i }).first();
    await expect(banner).toBeVisible();
    const button = page.getByRole("link", { name: "Escríbenos por WhatsApp" });
    await expect(button).toBeVisible();
    const [b, w] = await Promise.all([banner.boundingBox(), button.boundingBox()]);
    expect(b && w).toBeTruthy();
    const overlaps =
      w!.x < b!.x + b!.width && w!.x + w!.width > b!.x && w!.y < b!.y + b!.height && w!.y + w!.height > b!.y;
    expect(overlaps, "WhatsApp button overlaps the consent banner").toBe(false);
  });
});
