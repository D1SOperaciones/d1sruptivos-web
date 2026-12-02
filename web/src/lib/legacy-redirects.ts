/**
 * 301 redirects from the previous sites to the new routes. Consumed by
 * `redirects()` in next.config.ts and by e2e/redirects.spec.ts.
 * Full table, sources and reasoning: docs/redirecciones-301.md.
 *
 * Rules:
 *  - Only paths that do NOT exist in the new site (a redirect runs before the
 *    filesystem and would shadow a real page).
 *  - Matching is case-insensitive (Next.js default) and the query string is
 *    passed through to the destination (UTM tags survive).
 *  - `statusCode: 301` instead of `permanent: true` (308): the card asks for
 *    301, the most widely recognized permanent code. Both are permanent for
 *    Google; 308 also preserves the HTTP method, which is irrelevant for
 *    these GET-only pages.
 */

import { TEAM_PAGE_ENABLED } from "./features";

export interface LegacyRedirect {
  /** Old path (as it appeared in links: decoded, without trailing slash). */
  source: string;
  /** New path on www.d1sruptivos.com. A `#fragment` scrolls to the section. */
  destination: string;
  /** Where the old URL lived. */
  origin: "agency-template" | "wix";
}

export const LEGACY_REDIRECTS: readonly LegacyRedirect[] = [
  // "Agency template" (GoHighLevel site served on d1sruptivos.com until launch).
  { source: "/home", destination: "/", origin: "agency-template" },
  { source: "/nosotros", destination: "/#nosotros", origin: "agency-template" },
  { source: "/servicios", destination: "/#servicios", origin: "agency-template" },
  { source: "/casos-de-éxito", destination: "/#portafolio", origin: "agency-template" },
  { source: "/casos-de-exito", destination: "/#portafolio", origin: "agency-template" },
  { source: "/contacto", destination: "/cotizar", origin: "agency-template" },
  { source: "/termsprivacy", destination: "/aviso-de-privacidad", origin: "agency-template" },

  // Wix site (d1sruptivos.wixsite.com/home), in case its paths were ever
  // linked under the own domain. /contacto is covered above.
  { source: "/contact", destination: "/cotizar", origin: "wix" },
  { source: "/team", destination: TEAM_PAGE_ENABLED ? "/equipo" : "/", origin: "wix" },
  // "D1 HUB" pages with no public equivalent: home is the closest entry point.
  { source: "/members", destination: "/", origin: "wix" },
  { source: "/photo-albums", destination: "/", origin: "wix" },
  { source: "/limones", destination: "/", origin: "wix" },
];

/** Shape expected by `redirects()` in next.config.ts. */
export function legacyRedirectRules(): {
  source: string;
  destination: string;
  statusCode: 301;
}[] {
  return LEGACY_REDIRECTS.map(({ source, destination }) => ({
    source: encodeURI(source),
    destination,
    statusCode: 301,
  }));
}
