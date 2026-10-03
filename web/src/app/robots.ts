import type { MetadataRoute } from "next";
import { isProduction } from "@/lib/env";
import { SITE_URL } from "@/lib/site";

/**
 * Production (`APP_ENV=production`): allow everything and point to the
 * sitemap. Staging and development (including a server that forgot
 * `APP_ENV`): disallow everything so non-production deployments never get
 * crawled. Staging also sends `X-Robots-Tag: noindex, nofollow` on every
 * route (next.config.ts).
 *
 * Generated at build time: the value of APP_ENV during `next build` wins.
 * A production build without APP_ENV fails or logs a loud error
 * (src/lib/deploy-env.ts), so this never blocks Google silently.
 */
export default function robots(): MetadataRoute.Robots {
  if (!isProduction()) {
    return {
      rules: { userAgent: "*", disallow: "/" },
    };
  }

  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
