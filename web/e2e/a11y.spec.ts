import { expect, test } from "./fixtures";
import { caseStudies } from "../src/lib/data";
import { mockQuoteBackend } from "./quote-helpers";
import { expectNoSeriousViolations, revealAll } from "./a11y-helpers";
import { TEAM_PAGE_ENABLED } from "../src/lib/features";

/**
 * Automated WCAG 2.1 AA audit (axe-core): no serious/critical violations on
 * every route, on mobile and desktop. Tablet is skipped (same layout family).
 */
const ROUTES = [
  "/",
  "/cotizar",
  ...(TEAM_PAGE_ENABLED ? ["/equipo"] : []),
  "/aviso-de-privacidad",
  "/terminos",
  ...caseStudies.map((c) => `/portafolio/${c.slug}`),
  "/esta-pagina-no-existe",
];

test.beforeEach(async ({ page }) => {
  test.skip(test.info().project.name === "tablet", "a11y audit runs on mobile + desktop");
  // Local Turnstile stub: no third-party iframe/script in the audit.
  await mockQuoteBackend(page);
});

test.describe("axe: every route (cookie banner closed)", () => {
  for (const route of ROUTES) {
    test(`${route}`, async ({ page }) => {
      await page.goto(route);
      await revealAll(page);
      await expectNoSeriousViolations(page, route);
    });
  }
});

test.describe("axe: first-visit cookie banner open", () => {
  test.use({ consent: null });

  test("home with the banner (main view and preferences)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Tu privacidad" })).toBeVisible();
    await revealAll(page);
    await expectNoSeriousViolations(page, "/ (banner open)");

    await page.getByRole("button", { name: "Configurar" }).click();
    await expect(page.getByRole("region", { name: "Preferencias de cookies" })).toBeVisible();
    await expectNoSeriousViolations(page, "/ (banner preferences)");
  });
});

test.describe("axe: interactive states", () => {
  test("home with the mobile menu open", async ({ page }) => {
    test.skip(test.info().project.name !== "mobile", "mobile menu only");
    await page.goto("/");
    await revealAll(page);
    await page.getByRole("button", { name: "Abrir menú" }).click();
    await expect(page.locator("#mobile-menu")).toBeVisible();
    await expectNoSeriousViolations(page, "/ (mobile menu open)");
  });

  test("/cotizar showing validation errors", async ({ page }) => {
    await page.goto("/cotizar");
    await page.getByRole("button", { name: "Enviar solicitud" }).click();
    await expect(page.locator("[aria-invalid='true']").first()).toBeVisible();
    await expectNoSeriousViolations(page, "/cotizar (errors)");
  });
});
