import type { MetadataRoute } from "next";
import { caseStudies } from "@/lib/data";
import { SITE_URL } from "@/lib/site";

/**
 * Only indexable, launch-ready routes.
 *
 * Excluded on purpose:
 * - `/aviso-de-privacidad` and `/terminos`: they are `noindex` until the
 *   lawyer approves the text. A sitemap must not list noindex URLs.
 *   TODO(contenido): agregar ambas rutas cuando el abogado apruebe el texto
 *   (y se quite el `robots: { index: false }` de cada página).
 * - `/equipo`: still shows placeholder names, photos and bios. Listing it
 *   would push thin/placeholder content to search engines, and the page may
 *   be hidden at launch. It stays crawlable through internal links.
 *   TODO(contenido): agregar "/equipo" cuando tenga nombres, fotos y bios reales.
 *
 * `lastModified` is omitted: there is no real per-page modification date, and
 * a build timestamp would be inaccurate (Google ignores unreliable lastmod).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: SITE_URL },
    { url: `${SITE_URL}/cotizar` },
  ];

  const caseStudyRoutes: MetadataRoute.Sitemap = caseStudies.map((project) => ({
    url: `${SITE_URL}/portafolio/${project.slug}`,
    ...(project.image ? { images: [`${SITE_URL}${project.image}`] } : {}),
  }));

  return [...staticRoutes, ...caseStudyRoutes];
}
