import { expect, type Page } from "@playwright/test";

/** Local Cloudflare Turnstile stub that issues a token right away. */
const TURNSTILE_STUB = `
  (function () {
    var widgets = {}, seq = 0;
    window.turnstile = {
      render: function (el, opts) {
        var id = "w" + (++seq);
        widgets[id] = opts;
        setTimeout(function () { opts.callback && opts.callback("e2e-token-" + id); }, 30);
        return id;
      },
      reset: function () {},
      remove: function (id) { delete widgets[id]; },
    };
  })();
`;

export interface QuoteRequestLog {
  bodies: Record<string, unknown>[];
}

/**
 * Mocks Turnstile and POST /api/quote (no email, no CRM). Returns the
 * captured request bodies.
 */
export async function mockQuoteBackend(
  page: Page,
  response: { status: number; body: unknown } = { status: 200, body: { ok: true, simulated: true } },
): Promise<QuoteRequestLog> {
  const log: QuoteRequestLog = { bodies: [] };
  await page.route("https://challenges.cloudflare.com/turnstile/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/javascript", body: TURNSTILE_STUB }),
  );
  await page.route("**/api/quote", (route) => {
    log.bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({
      status: response.status,
      contentType: "application/json",
      body: JSON.stringify(response.body),
    });
  });
  return log;
}

/** Personal data typed by the test visitor (must never reach a tag). */
export const TEST_VISITOR = {
  name: "Prueba Analitica",
  company: "Empresa QA Tracking",
  email: "qa-tracking@example.com",
  phone: "+52 81 0000 0000",
  message: "Mensaje de prueba de analitica.",
} as const;

/** Fills /cotizar with valid data, the first service and the given budget. */
export async function fillQuoteForm(page: Page, budget: string): Promise<string> {
  const textInputs = page.locator("form input[type='text']");
  await textInputs.nth(0).fill(TEST_VISITOR.name);
  await textInputs.nth(1).fill(TEST_VISITOR.company);
  await page.locator("form input[type='email']").fill(TEST_VISITOR.email);
  await page.locator("form input[type='tel']").fill(TEST_VISITOR.phone);
  const firstService = page.locator("form fieldset label").first();
  await firstService.locator("input[type='checkbox']").check();
  await page.locator("form select").selectOption(budget);
  await page.locator("form textarea").fill(TEST_VISITOR.message);
  await expect(page.locator("form")).toHaveAttribute("data-verification", "ready");
  return (await firstService.innerText()).trim();
}
