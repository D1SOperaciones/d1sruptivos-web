import { expect, test, type Page } from "@playwright/test";

const requiredErrors = [
  "Cuéntanos tu nombre completo.",
  "¿Cómo se llama tu empresa o marca?",
  "Necesitamos un email para contactarte.",
  "Déjanos un teléfono o WhatsApp.",
  "Selecciona al menos un servicio.",
  "Cuéntanos brevemente sobre tu proyecto.",
];

// Backend endpoint does not exist yet (submission is simulated in QuoteForm).
// TODO(qa): point QUOTE_ENDPOINT at the real route once backend-forms lands it,
// then drop the fixme. The route is always mocked so no real email is sent.
const QUOTE_ENDPOINT = "**/api/quote";

async function fillValidForm(page: Page): Promise<void> {
  const textInputs = page.locator("form input[type='text']");
  await textInputs.nth(0).fill("Prueba QA");
  await textInputs.nth(1).fill("Empresa QA");
  await page.locator("form input[type='email']").fill("qa@example.com");
  await page.locator("form input[type='tel']").fill("+52 81 0000 0000");
  await page.locator("form input[type='checkbox']").first().check();
  await page.locator("form textarea").fill("Mensaje de prueba automatizada.");
}

test.describe("/cotizar quote form", () => {
  test.beforeEach(async ({ page }) => {
    const response = await page.goto("/cotizar");
    expect(response?.status()).toBe(200);
  });

  test("submitting empty shows validation errors", async ({ page }) => {
    await page.locator("form button[type='submit']").click();
    for (const message of requiredErrors) {
      await expect(page.getByText(message, { exact: true })).toBeVisible();
    }
    await expect(page.getByText("¡Cotización enviada!")).toHaveCount(0);
  });

  test("invalid email shows a specific error", async ({ page }) => {
    await page.locator("form input[type='email']").fill("no-es-un-email");
    await page.locator("form button[type='submit']").click();
    await expect(page.getByText("Ese email no parece válido.", { exact: true })).toBeVisible();
  });

  test.fixme("successful submission with mocked endpoint", async ({ page }) => {
    await page.route(QUOTE_ENDPOINT, (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }),
    );
    await fillValidForm(page);
    await page.locator("form button[type='submit']").click();
    await expect(page.getByText("¡Cotización enviada!")).toBeVisible();
  });

  test.fixme("server error with mocked endpoint shows an error message", async ({ page }) => {
    await page.route(QUOTE_ENDPOINT, (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: '{"ok":false}' }),
    );
    await fillValidForm(page);
    await page.locator("form button[type='submit']").click();
    await expect(page.getByText("¡Cotización enviada!")).toHaveCount(0);
    await expect(page.getByRole("alert")).toBeVisible();
  });
});
