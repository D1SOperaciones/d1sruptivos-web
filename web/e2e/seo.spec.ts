import { expect, test, type Page } from "@playwright/test";
import { caseStudies } from "../src/lib/data";

/** Every indexable or public route that must expose its own SEO metadata. */
const ROUTES = [
  "/",
  "/cotizar",
  "/equipo",
  "/aviso-de-privacidad",
  "/terminos",
  ...caseStudies.map((project) => `/portafolio/${project.slug}`),
];

interface HeadSeo {
  title: string;
  description: string | null;
  canonicals: string[];
  ogUrl: string | null;
  ogImage: string | null;
}

async function readHeadSeo(page: Page): Promise<HeadSeo> {
  return page.evaluate(() => ({
    title: document.title,
    description:
      document.querySelector('meta[name="description"]')?.getAttribute("content") ?? null,
    canonicals: [...document.querySelectorAll('link[rel="canonical"]')].map(
      (link) => link.getAttribute("href") ?? "",
    ),
    ogUrl: document.querySelector('meta[property="og:url"]')?.getAttribute("content") ?? null,
    ogImage:
      document.querySelector('meta[property="og:image"]')?.getAttribute("content") ?? null,
  }));
}

function normalizedPath(url: string): string {
  const { pathname } = new URL(url);
  return pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
}

test.describe("SEO metadata", () => {
  // Data-only checks: run once, not per viewport.
  test.beforeEach(() => {
    test.skip(test.info().project.name !== "desktop", "viewport-independent checks");
  });

  test("each route has a single absolute canonical, unique title/description and og:url", async ({
    page,
  }) => {
    const seen = { title: new Map<string, string>(), description: new Map<string, string>(), canonical: new Map<string, string>() };

    for (const route of ROUTES) {
      const response = await page.goto(route);
      expect(response?.status(), route).toBe(200);
      const seo = await readHeadSeo(page);

      expect(seo.canonicals, `${route}: exactly one canonical`).toHaveLength(1);
      const [canonical] = seo.canonicals;
      expect(canonical, `${route}: canonical is absolute`).toMatch(/^https?:\/\//);
      expect(normalizedPath(canonical), `${route}: canonical path`).toBe(route);
      expect(seo.ogUrl, `${route}: og:url matches canonical`).toBe(canonical);
      expect(seo.ogImage, `${route}: og:image`).toMatch(/^https?:\/\/.+opengraph-image/);
      expect(seo.title, `${route}: brand in title`).toContain("D1SRUPTIVOS");
      expect(seo.title, `${route}: no duplicated brand suffix`).not.toMatch(
        /D1SRUPTIVOS.*— D1SRUPTIVOS/,
      );
      expect(seo.description, `${route}: description`).toBeTruthy();

      for (const [key, value] of [
        ["title", seo.title],
        ["description", seo.description ?? ""],
        ["canonical", canonical],
      ] as const) {
        const previous = seen[key].get(value);
        expect(previous, `${route}: ${key} duplicated with ${previous}`).toBeUndefined();
        seen[key].set(value, route);
      }
    }
  });

  test("404 has no canonical and is noindex", async ({ page }) => {
    const response = await page.goto("/ruta-que-no-existe");
    expect(response?.status()).toBe(404);
    const seo = await readHeadSeo(page);
    expect(seo.canonicals).toHaveLength(0);
    expect(seo.title).toBe("Página no encontrada — D1SRUPTIVOS");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  for (const project of caseStudies) {
    test(`/portafolio/${project.slug}/opengraph-image renders a PNG`, async ({ request }) => {
      const response = await request.get(`/portafolio/${project.slug}/opengraph-image`);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain("image/png");
    });
  }
});
