import { type Page } from "@playwright/test";
import {
  expect,
  readDataLayer,
  recordTrackingRequests,
  stubTrackingScripts,
  test,
} from "./fixtures";
import { expectNoHorizontalOverflow } from "./helpers";

const CONSENT_COOKIE = "d1s_consent";

function banner(page: Page) {
  return page.getByRole("region", { name: /Tu privacidad|Preferencias de cookies/ });
}

async function consentCookie(page: Page): Promise<string | undefined> {
  const cookies = await page.context().cookies();
  return cookies.find((c) => c.name === CONSENT_COOKIE)?.value;
}

/**
 * Waits for the page load plus a grace period for client-side loaders
 * (`networkidle` never settles on /cotizar because of Turnstile).
 */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("load");
  await page.waitForTimeout(1500);
}

/** Visits a few pages and interacts like a visitor would. */
async function browseAround(page: Page): Promise<void> {
  await page.goto("/");
  await page.mouse.wheel(0, 4000);
  await settle(page);
  await page.goto("/cotizar");
  await settle(page);
}

function consentCommands(dataLayer: unknown[][]): unknown[][] {
  return dataLayer.filter((entry) => entry[0] === "consent");
}

test.describe("cookie consent: first visit", () => {
  test.use({ consent: null });

  test("banner is shown as a labelled region with the three choices", async ({ page }) => {
    await page.goto("/");
    const region = banner(page);
    await expect(region).toBeVisible();
    await expect(region.getByRole("button", { name: "Aceptar todo" })).toBeVisible();
    await expect(region.getByRole("button", { name: "Solo necesarias" })).toBeVisible();
    await expect(region.getByRole("button", { name: "Configurar" })).toBeVisible();
    await expect(region.getByRole("link", { name: "Aviso de privacidad" })).toHaveAttribute(
      "href",
      "/aviso-de-privacidad#cookies",
    );
    await expectNoHorizontalOverflow(page);
  });

  test("without a decision no analytics or Meta request is made", async ({ page }) => {
    await stubTrackingScripts(page);
    const tracking = recordTrackingRequests(page);
    await browseAround(page);
    await expect(banner(page)).toBeVisible();
    expect(tracking, `tracking requests without consent:\n${tracking.join("\n")}`).toEqual([]);

    // Consent Mode v2 defaults are set (all denied) and never updated.
    const commands = consentCommands(await readDataLayer(page));
    expect(commands[0]).toEqual([
      "consent",
      "default",
      {
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
        analytics_storage: "denied",
      },
    ]);
    expect(commands.filter((c) => c[1] === "update")).toEqual([]);
  });

  test("Consent Mode default is the first dataLayer command", async ({ page }) => {
    await page.goto("/");
    const first = (await readDataLayer(page))[0];
    expect(first?.[0]).toBe("consent");
    expect(first?.[1]).toBe("default");
  });

  test("'Solo necesarias' persists, hides the banner and loads nothing", async ({ page }) => {
    await stubTrackingScripts(page);
    const tracking = recordTrackingRequests(page);
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Solo necesarias" }).click();
    await expect(banner(page)).toHaveCount(0);
    expect(await consentCookie(page)).toMatch(/^v1:a0:m0:\d+$/);

    await page.reload();
    await settle(page);
    await expect(banner(page)).toHaveCount(0);
    await browseAround(page);
    expect(tracking, `tracking requests after "Solo necesarias":\n${tracking.join("\n")}`).toEqual([]);
  });

  test("'Aceptar todo' stores the choice and updates Consent Mode", async ({ page }) => {
    await stubTrackingScripts(page);
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Aceptar todo" }).click();
    await expect(banner(page)).toHaveCount(0);
    expect(await consentCookie(page)).toMatch(/^v1:a1:m1:\d+$/);
    const granted = {
      ad_storage: "granted",
      ad_user_data: "granted",
      ad_personalization: "granted",
      analytics_storage: "granted",
    };
    expect(consentCommands(await readDataLayer(page))).toContainEqual(["consent", "update", granted]);

    // After a reload the stored choice is applied right after the defaults.
    await page.reload();
    await expect(banner(page)).toHaveCount(0);
    const commands = consentCommands(await readDataLayer(page));
    expect(commands[0]?.[1]).toBe("default");
    expect(commands[1]).toEqual(["consent", "update", granted]);
  });

  test("'Configurar' lets the visitor pick categories with the keyboard", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Configurar" }).click();
    const prefs = page.getByRole("region", { name: "Preferencias de cookies" });
    await expect(prefs).toBeVisible();
    const analytics = prefs.getByRole("checkbox", { name: /Analítica/ });
    await expect(analytics).toBeFocused();
    await expect(prefs.getByRole("checkbox", { name: /Necesarias/ })).toBeDisabled();
    await page.keyboard.press("Space");
    await expect(analytics).toBeChecked();
    await expect(prefs.getByRole("checkbox", { name: /Marketing/ })).not.toBeChecked();
    await prefs.getByRole("button", { name: "Guardar preferencias" }).click();
    await expect(banner(page)).toHaveCount(0);
    expect(await consentCookie(page)).toMatch(/^v1:a1:m0:\d+$/);
  });

  test("Esc closes the banner without granting anything", async ({ page }) => {
    await page.goto("/");
    await banner(page).getByRole("button", { name: "Aceptar todo" }).focus();
    await page.keyboard.press("Escape");
    await expect(banner(page)).toHaveCount(0);
    expect(await consentCookie(page)).toBeUndefined();
  });

  test("banner does not block navigation", async ({ page }) => {
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
    const width = page.viewportSize()?.width ?? 1280;
    if (width < 768) await page.getByRole("button", { name: "Abrir menú" }).click();
    await page.locator("header").getByRole("link", { name: "Cotiza tu proyecto" }).click();
    await expect(page).toHaveURL(/\/cotizar$/);
  });

  test("publishes --consent-banner-height for floating buttons", async ({ page }) => {
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
    const readVar = () =>
      page.evaluate(() =>
        document.documentElement.style.getPropertyValue("--consent-banner-height"),
      );
    const width = page.viewportSize()?.width ?? 1280;
    if (width < 640) {
      // Full-width banner on phones: floating buttons must move up.
      expect(Number.parseInt(await readVar(), 10)).toBeGreaterThan(0);
    } else {
      // Bottom-left card: the bottom-right corner stays free.
      expect(await readVar()).toBe("0px");
      const box = await banner(page).boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(width - 96);
    }
    await banner(page).getByRole("button", { name: "Solo necesarias" }).click();
    await expect.poll(readVar).toBe("0px");
  });
});

test.describe("cookie consent: returning visitor", () => {
  test.use({ consent: "necessary" });

  test("can reopen preferences from the Footer and change the choice", async ({ page }) => {
    await page.goto("/");
    await expect(banner(page)).toHaveCount(0);
    const opener = page.locator("footer").getByRole("button", { name: "Preferencias de cookies" });
    await opener.click();

    const prefs = page.getByRole("region", { name: "Preferencias de cookies" });
    await expect(prefs).toBeVisible();
    await expect(prefs).toBeFocused();
    await expect(prefs.getByRole("checkbox", { name: /Analítica/ })).not.toBeChecked();

    // Esc closes without changes and returns focus to the Footer button.
    await page.keyboard.press("Escape");
    await expect(prefs).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(await consentCookie(page)).toMatch(/^v1:a0:m0:\d+$/);

    await opener.click();
    await prefs.getByRole("checkbox", { name: /Marketing/ }).check();
    await prefs.getByRole("button", { name: "Guardar preferencias" }).click();
    await expect(prefs).toHaveCount(0);
    expect(await consentCookie(page)).toMatch(/^v1:a0:m1:\d+$/);

    await page.reload();
    await expect(banner(page)).toHaveCount(0);
    await page.locator("footer").getByRole("button", { name: "Preferencias de cookies" }).click();
    await expect(prefs.getByRole("checkbox", { name: /Marketing/ })).toBeChecked();
  });

  test("an outdated consent version asks again", async ({ page, context, baseURL }) => {
    await context.addCookies([
      { name: CONSENT_COOKIE, value: "v0:a1:m1:1700000000", url: baseURL!, sameSite: "Lax" },
    ]);
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
  });
});
