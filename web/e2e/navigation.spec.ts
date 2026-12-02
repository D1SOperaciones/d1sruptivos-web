import { expect, test } from "./fixtures";
import { collectInternalPaths, expectNoHorizontalOverflow } from "./helpers";
import { TEAM_PAGE_ENABLED } from "../src/lib/features";

test.describe("home & navigation", () => {
  test("home loads with status 200 and a single h1", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
  });

  test("home has no horizontal overflow", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("load");
    await expectNoHorizontalOverflow(page);
  });

  for (const scope of ["header", "footer"] as const) {
    test(`${scope} internal links respond 200`, async ({ page, request }) => {
      await page.goto("/");
      const paths = await collectInternalPaths(page, scope);
      expect(paths.length, `no internal links found in <${scope}>`).toBeGreaterThan(0);
      for (const path of paths) {
        const res = await request.get(path);
        expect(res.status(), `${scope} link ${path}`).toBe(200);
      }
    });
  }

  test("nav/footer section anchors exist on the home page", async ({ page }) => {
    await page.goto("/");
    const hashes = await page
      .locator("header a[href*='#'], footer a[href*='#']")
      .evaluateAll((anchors) =>
        anchors.map((a) => new URL((a as HTMLAnchorElement).href).hash.slice(1)),
      );
    for (const id of new Set(hashes)) {
      await expect(page.locator(`[id="${id}"]`), `missing section #${id}`).toHaveCount(1);
    }
  });

  test("nav link navigates (mobile menu aware)", async ({ page }) => {
    await page.goto("/");
    const width = page.viewportSize()?.width ?? 1280;
    // The nav collapses into a hamburger below the `md` breakpoint (768px).
    if (width < 768) {
      await page.getByRole("button", { name: "Abrir menú" }).click();
    }
    await page.locator("header").getByRole("link", { name: "Cotiza tu proyecto" }).click();
    await expect(page).toHaveURL(/\/cotizar$/);
  });

  test("/equipo stays hidden while TEAM_PAGE_ENABLED is false", async ({ page }) => {
    test.skip(TEAM_PAGE_ENABLED, "the team page is enabled");
    await page.goto("/");
    await expect(page.locator('a[href="/equipo"]')).toHaveCount(0);
    const response = await page.goto("/equipo");
    expect(response?.status()).toBe(404);
  });

  for (const path of ["/cotizar", ...(TEAM_PAGE_ENABLED ? ["/equipo"] : [])]) {
    test(`${path} responds 200 without horizontal overflow`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expectNoHorizontalOverflow(page);
    });
  }
});
