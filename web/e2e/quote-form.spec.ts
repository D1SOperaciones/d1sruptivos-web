import { expect, test, type Page } from "@playwright/test";

const requiredErrors = [
  "Cuéntanos tu nombre completo.",
  "¿Cómo se llama tu empresa o marca?",
  "Necesitamos un email para contactarte.",
  "Déjanos un teléfono o WhatsApp.",
  "Selecciona al menos un servicio.",
  "Cuéntanos brevemente sobre tu proyecto.",
];

// The real route is POST /api/quote. UI tests always mock it with page.route,
// so no request reaches the server and no email is ever sent.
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

  test("client validation does not call the endpoint", async ({ page }) => {
    let calls = 0;
    await page.route(QUOTE_ENDPOINT, (route) => {
      calls += 1;
      return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    });
    await page.locator("form button[type='submit']").click();
    await expect(page.getByText(requiredErrors[0], { exact: true })).toBeVisible();
    expect(calls).toBe(0);
  });

  test("successful submission with mocked endpoint", async ({ page }) => {
    const captured: { body?: Record<string, unknown> } = {};
    await page.route(QUOTE_ENDPOINT, (route) => {
      captured.body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    });
    await fillValidForm(page);
    await page.locator("form button[type='submit']").click();
    await expect(page.getByText("¡Cotización enviada!")).toBeVisible();
    expect(captured.body).toMatchObject({
      name: "Prueba QA",
      company: "Empresa QA",
      email: "qa@example.com",
      services: [expect.any(String)],
    });
    expect(String(captured.body?.idempotencyKey)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  test("server error with mocked endpoint shows an error message", async ({ page }) => {
    await page.route(QUOTE_ENDPOINT, (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: '{"ok":false}' }),
    );
    await fillValidForm(page);
    await page.locator("form button[type='submit']").click();
    await expect(page.getByText("¡Cotización enviada!")).toHaveCount(0);
    await expect(page.locator("form").getByRole("alert")).toBeVisible();
    // Retry is offered and the form keeps the visitor's data.
    await expect(page.locator("form button[type='submit']")).toHaveText("Reintentar envío");
    await expect(page.locator("form button[type='submit']")).toBeEnabled();
    await expect(page.locator("form input[type='email']")).toHaveValue("qa@example.com");
  });

  test("retry after an error reuses the idempotency key and succeeds", async ({ page }) => {
    const keys: string[] = [];
    await page.route(QUOTE_ENDPOINT, (route) => {
      const data = route.request().postDataJSON() as { idempotencyKey: string };
      keys.push(data.idempotencyKey);
      return keys.length === 1
        ? route.fulfill({ status: 502, contentType: "application/json", body: '{"ok":false}' })
        : route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    });
    await fillValidForm(page);
    await page.locator("form button[type='submit']").click();
    await expect(page.locator("form").getByRole("alert")).toBeVisible();
    await page.locator("form button[type='submit']").click();
    await expect(page.getByText("¡Cotización enviada!")).toBeVisible();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  test("submit button is disabled while sending", async ({ page }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    await page.route(QUOTE_ENDPOINT, async (route) => {
      calls += 1;
      await gate;
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    });
    await fillValidForm(page);
    const button = page.locator("form button[type='submit']");
    await button.click();
    await expect(button).toBeDisabled();
    await expect(button).toHaveText("Enviando...");
    // Enter key while in flight must not trigger a second request.
    await page.locator("form input[type='email']").press("Enter");
    release();
    await expect(page.getByText("¡Cotización enviada!")).toBeVisible();
    expect(calls).toBe(1);
  });
});
