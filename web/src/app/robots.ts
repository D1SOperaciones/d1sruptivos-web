import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Production (Vercel `VERCEL_ENV=production`): allow everything and point to
 * the sitemap. Any other environment (Preview, Development, local `next
 * start`): disallow everything so non-production deployments never get
 * crawled.
 *
 * Note: if the site is ever deployed outside Vercel, set `VERCEL_ENV=production`
 * in that environment or this file will block crawlers.
 */
export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV !== "production") {
    return {
      rules: { userAgent: "*", disallow: "/" },
    };
  }

  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
