import { expect, test } from "@playwright/test";

const missingPaths = ["/portafolio/no-existe", "/url-inventada"];

test.describe("404 handling", () => {
  for (const path of missingPaths) {
    test(`${path} responds 404`, async ({ request }) => {
      const res = await request.get(path);
      expect(res.status()).toBe(404);
    });
  }

  // The branded not-found page is being built in a parallel card.
  // TODO(qa): enable once `src/app/not-found.tsx` lands; adjust copy/selectors to it.
  test.fixme("404 page shows the branded not-found content", async ({ page }) => {
    const response = await page.goto("/url-inventada");
    expect(response?.status()).toBe(404);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();
    await expect(page.locator("main a[href='/']").first()).toBeVisible();
  });
});
