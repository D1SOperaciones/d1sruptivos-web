import { expect, test } from "./fixtures";
import { mockQuoteBackend, TEST_VISITOR } from "./quote-helpers";
import { activeElementInfo, tabUntil } from "./a11y-helpers";
import { TEAM_PAGE_ENABLED } from "../src/lib/features";

/**
 * Keyboard-only navigation (WCAG 2.1.1, 2.4.1, 2.4.3, 2.4.7): Tab / Shift+Tab
 * / Enter / Space / Esc. No mouse and no programmatic .focus() in these tests.
 */

const isMobile = () => test.info().project.name === "mobile";

test.describe("skip link and Nav", () => {
  test("first Tab reaches the skip link, which jumps to <main>", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Saltar al contenido" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();

    await page.keyboard.press("Enter");
    await expect(page.locator("main#contenido")).toBeFocused();

    // The next Tab continues inside the content (Hero CTA), not in the Nav.
    await page.keyboard.press("Tab");
    const next = await activeElementInfo(page);
    expect(await page.evaluate(() => !!document.activeElement?.closest("main"))).toBe(true);
    expect(next.href).toBe("/cotizar");
  });

  test("after the skip link, Tab walks the Nav in visual order", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab"); // skip link
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "D1SRUPTIVOS, ir al inicio" })).toBeFocused();

    if (isMobile()) {
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Abrir menú" })).toBeFocused();
      return;
    }
    const expected = [
      "Servicios",
      "Portafolio",
      "Nosotros",
      ...(TEAM_PAGE_ENABLED ? ["Equipo"] : []),
      "Cotiza tu proyecto",
    ];
    for (const name of expected) {
      await page.keyboard.press("Tab");
      await expect(page.locator("header").getByRole("link", { name, exact: true })).toBeFocused();
    }
    // Shift+Tab goes back.
    await page.keyboard.press("Shift+Tab");
    await expect(
      page.locator("header").getByRole("link", { name: expected[expected.length - 2], exact: true }),
    ).toBeFocused();
  });

  test("focused elements show a visible focus indicator", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const style = await page.evaluate(() => {
      const s = getComputedStyle(document.activeElement as Element);
      return { outline: s.outlineStyle, width: s.outlineWidth, shadow: s.boxShadow };
    });
    expect(style.outline).toBe("solid");
    expect(style.width).toBe("2px");
    expect(style.shadow).not.toBe("none");
  });
});

test.describe("mobile menu", () => {
  test.beforeEach(() => {
    test.skip(!isMobile(), "mobile menu only exists below md");
  });

  test("opens with Enter, Tab enters it, Esc closes it and returns focus", async ({ page }) => {
    await page.goto("/");
    const button = page.locator("header button[aria-controls='mobile-menu']");
    const menu = page.locator("#mobile-menu");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(menu).toBeHidden();

    await tabUntil(page, "header button[aria-controls='mobile-menu']");
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(button).toHaveAccessibleName("Cerrar menú");
    await expect(menu).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(menu.getByRole("link", { name: "Servicios" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute("aria-expanded", "false");
  });

  test("Enter on a menu link navigates and closes the menu", async ({ page }) => {
    await page.goto("/");
    await tabUntil(page, "header button[aria-controls='mobile-menu']");
    await page.keyboard.press("Enter");
    await tabUntil(page, "#mobile-menu a[href='/cotizar']");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/cotizar$/);
    await expect(page.locator("#mobile-menu")).toBeHidden();
  });

  test("Space toggles the menu too", async ({ page }) => {
    await page.goto("/");
    await tabUntil(page, "header button[aria-controls='mobile-menu']");
    await page.keyboard.press("Space");
    await expect(page.locator("#mobile-menu")).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.locator("#mobile-menu")).toBeHidden();
  });
});

test.describe("/cotizar with the keyboard only", () => {
  test("empty submit moves focus to the first invalid field with its error", async ({ page }) => {
    await mockQuoteBackend(page);
    await page.goto("/cotizar");
    await tabUntil(page, "#quote-name");
    await page.keyboard.press("Enter"); // implicit submit from a text field

    const name = page.locator("#quote-name");
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveAccessibleDescription("Cuéntanos tu nombre completo.");
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("checkbox").first()).toHaveAccessibleDescription(
      "Selecciona al menos un servicio.",
    );
  });

  test("every field has a label; the honeypot is never reachable", async ({ page }) => {
    await mockQuoteBackend(page);
    await page.goto("/cotizar");
    for (const label of [
      "Nombre completo",
      "Empresa / marca",
      "Email",
      "Teléfono / WhatsApp",
      "Presupuesto estimado (opcional)",
      "Cuéntanos sobre tu proyecto",
    ]) {
      await expect(page.getByLabel(label, { exact: true })).toBeVisible();
    }

    // Walk the whole form with Tab: the honeypot never takes focus.
    await tabUntil(page, "#quote-name");
    for (let i = 0; i < 20; i++) {
      const info = await activeElementInfo(page);
      expect(info.name).not.toBe("qf_extra");
      if (info.tag === "button" && info.text.includes("Enviar solicitud")) break;
      await page.keyboard.press("Tab");
    }
    await expect(page.getByRole("button", { name: "Enviar solicitud" })).toBeFocused();
  });

  test("fill and submit using only Tab, typing, Space and Enter", async ({ page }) => {
    const log = await mockQuoteBackend(page);
    await page.goto("/cotizar");
    await expect(page.locator("form")).toHaveAttribute("data-verification", "ready");

    await tabUntil(page, "#quote-name");
    await page.keyboard.type(TEST_VISITOR.name);
    await page.keyboard.press("Tab");
    await expect(page.locator("#quote-company")).toBeFocused();
    await page.keyboard.type(TEST_VISITOR.company);
    await page.keyboard.press("Tab");
    await page.keyboard.type(TEST_VISITOR.email);
    await page.keyboard.press("Tab");
    await page.keyboard.type(TEST_VISITOR.phone);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("checkbox").first()).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByRole("checkbox").first()).toBeChecked();

    await tabUntil(page, "#quote-message");
    await page.keyboard.type(TEST_VISITOR.message);
    await tabUntil(page, "button[type='submit']");
    await page.keyboard.press("Enter");

    const heading = page.getByRole("heading", { name: "¡Cotización enviada!" });
    await expect(heading).toBeVisible();
    // Focus lands on the success message, not on <body>.
    await expect(heading).toBeFocused();
    expect(log.bodies).toHaveLength(1);
    expect(log.bodies[0]).toMatchObject({ name: TEST_VISITOR.name, email: TEST_VISITOR.email });
  });
});

test.describe("cookie banner (non-modal) and focus order", () => {
  test.use({ consent: null });

  test("skip link first, then the banner, then the Nav; Esc closes it", async ({ page }) => {
    await page.goto("/");
    const banner = page.getByRole("region", { name: "Tu privacidad" });
    await expect(banner).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(banner.getByRole("link", { name: "Aviso de privacidad" })).toBeFocused();
    for (const name of ["Aceptar todo", "Solo necesarias", "Configurar"]) {
      await page.keyboard.press("Tab");
      await expect(banner.getByRole("button", { name })).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "D1SRUPTIVOS, ir al inicio" })).toBeFocused();

    // Back into the banner and dismiss it with Esc: no focus trap, no orphan focus.
    await page.keyboard.press("Shift+Tab");
    await expect(banner.getByRole("button", { name: "Configurar" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(banner).toBeHidden();
    // The sequential focus point is kept: the next Tab continues at the Nav.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "D1SRUPTIVOS, ir al inicio" })).toBeFocused();
  });
});

test.describe("floating WhatsApp button", () => {
  test("is not a tab stop while hidden over a CTA", async ({ page }) => {
    test.skip(!isMobile(), "the submit is full-width (under the button) only on mobile");
    await page.goto("/cotizar");
    const submit = page.locator("form button[type='submit']");
    await submit.scrollIntoViewIfNeeded();
    await submit.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      window.scrollBy(0, rect.bottom - (window.innerHeight - 24));
    });
    const button = page.getByTestId("whatsapp-button");
    await expect(button).toBeHidden();
    // visibility:hidden elements are skipped by sequential focus navigation.
    const focusable = await button.evaluate((el) => {
      (el as HTMLElement).focus();
      return document.activeElement === el;
    });
    expect(focusable).toBe(false);
  });
});
