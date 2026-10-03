/**
 * Public hostnames of the site. No imports: also loaded by next.config.ts.
 * DNS / hosting setup: docs/dominio-dns.md and docs/deploy-hostinger.md.
 */

/** Canonical production origin: www is primary, the apex 301s to it. */
export const PRODUCTION_SITE_URL = "https://www.d1sruptivos.com";

/** Staging origin (Hostinger app built from the `develop` branch). */
export const STAGING_SITE_URL = "https://staging.d1sruptivos.com";

/** Bare domain: only exists to redirect to PRODUCTION_SITE_URL. */
export const APEX_HOST = "d1sruptivos.com";

export const LOCAL_SITE_URL = "http://localhost:3000";
