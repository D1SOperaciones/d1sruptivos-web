import { expect, test } from "@playwright/test";
import { caseStudies } from "../src/lib/data";
import { expectNoHorizontalOverflow } from "./helpers";

test.describe("portfolio case studies", () => {
  test("data.ts exposes case studies", () => {
    expect(caseStudies.length).toBeGreaterThan(0);
  });

  for (const project of caseStudies) {
    test(`/portafolio/${project.slug} renders ${project.client}`, async ({ page }) => {
      const response = await page.goto(`/portafolio/${project.slug}`);
      expect(response?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toHaveText(project.headline);
      // Client identity: the brand logo (alt "Logo de <client>") or the text fallback.
      const clientIdentity = page
        .getByRole("img", { name: `Logo de ${project.client}`, exact: true })
        .or(page.getByText(project.client, { exact: true }))
        .first();
      await expect(clientIdentity).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  }
});
