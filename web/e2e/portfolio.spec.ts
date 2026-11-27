import { expect, test } from "./fixtures";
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
      if (project.isotipo) {
        // "Isotipo degradado" hero: no full-logo panel. The isotipo is a
        // decorative watermark inlined as <svg> (no request, not an LCP
        // image), hidden from assistive tech; the client name lives in the h1.
        const hero = page.locator("main section").first();
        const watermark = hero.locator('[aria-hidden="true"] > svg[aria-hidden="true"]');
        await expect(watermark).toHaveCount(1);
        await expect(watermark).toBeVisible();
        await expect(watermark).toHaveAttribute("focusable", "false");
        await expect(hero.locator(`img[src="${project.isotipo}"]`)).toHaveCount(0);
        await expect(page.locator("h1")).toContainText(project.client);
        await expectNoHorizontalOverflow(page);
        return;
      }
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

test.describe("ImpulsamosMarquee (case study footer band)", () => {
  const path = `/portafolio/${caseStudies[0].slug}`;
  const tagline = "Expertos en llevarte al éxito";
  const track = ".marquee.bg-primary .animate-marquee";

  test("the tagline is exposed once and the band can be paused", async ({ page }) => {
    await page.goto(path);
    // 12 visual copies for the seamless loop; only the first one is not a clone.
    await expect(page.locator(track).getByText(tagline, { exact: true })).toHaveCount(12);
    await expect(page.locator(`${track} [data-marquee-clone]`)).toHaveCount(11);
    await expect(
      page.locator(`${track} [data-marquee-clone]:not([aria-hidden="true"])`),
    ).toHaveCount(0);

    await page.getByRole("button", { name: "Pausar animación de banner" }).click();
    await expect(
      page.getByRole("button", { name: "Reanudar animación de banner" }),
    ).toBeVisible();
    await expect(page.locator(track)).toHaveCSS("animation-play-state", "paused");
  });

  test("with reduced motion it stays still with a single tagline", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await expect(page.locator(track)).toHaveCSS("animation-name", "none");
    await expect(
      page.locator(track).getByText(tagline, { exact: true }).filter({ visible: true }),
    ).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: "Pausar animación de banner" }),
    ).toBeHidden();
  });
});
