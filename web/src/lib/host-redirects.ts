/**
 * Host-based 301: the apex (d1sruptivos.com) always goes to the canonical
 * www origin, keeping path and query string. Consumed by next.config.ts and
 * e2e/redirects.spec.ts. Context: docs/dominio-dns.md.
 *
 * Order matters (first match wins):
 *  1. Legacy paths on the apex go straight to their NEW www destination
 *     (d1sruptivos.com/contacto -> https://www.d1sruptivos.com/cotizar):
 *     one hop instead of apex -> www -> new path. The old GoHighLevel site
 *     lived on the apex, so these are the URLs Google and old links have.
 *  2. Everything else on the apex -> same path on www.
 *  3. Legacy paths on any other host (www, staging, localhost) -> new path.
 *
 * Plain http -> https is handled before the app by Hostinger ("Force HTTPS"
 * in hPanel), so http://d1sruptivos.com/x costs 2 hops (https, then www).
 *
 * Imported by next.config.ts: relative imports only.
 */
import { APEX_HOST, PRODUCTION_SITE_URL } from "./domains";
import { legacyRedirectRules } from "./legacy-redirects";

export interface RedirectRule {
  source: string;
  destination: string;
  statusCode: 301;
  has?: { type: "host"; value: string }[];
}

const onApex = [{ type: "host" as const, value: APEX_HOST }];

/** Every redirect of the site, in the order next.config.ts must return them. */
export function siteRedirectRules(): RedirectRule[] {
  const legacy = legacyRedirectRules();
  return [
    ...legacy.map((rule) => ({
      ...rule,
      destination: `${PRODUCTION_SITE_URL}${rule.destination}`,
      has: onApex,
    })),
    {
      source: "/:path*",
      destination: `${PRODUCTION_SITE_URL}/:path*`,
      statusCode: 301 as const,
      has: onApex,
    },
    ...legacy,
  ];
}
