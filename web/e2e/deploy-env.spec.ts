import { expect, test } from "@playwright/test";
import { checkBuildEnv, checkRuntimeEnv, deploymentSignals } from "../src/lib/deploy-env";
import { resolveAppEnv, resolveExplicitAppEnv } from "../src/lib/env";
import { siteRedirectRules } from "../src/lib/host-redirects";
import { buildContentSecurityPolicy, securityHeaders } from "../src/lib/security-headers";

/**
 * Unit-style checks of the deployment environment contract and its guards
 * (src/lib/env.ts, src/lib/deploy-env.ts). No server involved: run once.
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "pure functions: run once (desktop project)");
});

const PROD_URL = "https://www.d1sruptivos.com";
const STAGING_URL = "https://staging.d1sruptivos.com";

test.describe("resolveAppEnv", () => {
  test("APP_ENV wins, then NEXT_PUBLIC_APP_ENV, then Vercel, else development", () => {
    expect(resolveAppEnv({ APP_ENV: "staging", VERCEL_ENV: "production" })).toBe("staging");
    expect(resolveAppEnv({ NEXT_PUBLIC_APP_ENV: "production" })).toBe("production");
    expect(resolveAppEnv({ VERCEL_ENV: "preview" })).toBe("staging");
    expect(resolveAppEnv({ NEXT_PUBLIC_VERCEL_ENV: "production" })).toBe("production");
    expect(resolveAppEnv({})).toBe("development");
    expect(resolveAppEnv({ APP_ENV: "prod" })).toBe("development");
    expect(resolveExplicitAppEnv({})).toBeNull();
    expect(resolveExplicitAppEnv({ APP_ENV: " production " })).toBe("production");
  });
});

test.describe("build guard (checkBuildEnv)", () => {
  test("local / CI test build without APP_ENV: warning only", () => {
    const res = checkBuildEnv({ NODE_ENV: "production" });
    expect(res.errors).toEqual([]);
    expect(res.warnings.join(" ")).toContain("APP_ENV is not set");
    expect(res.appEnv).toBeNull();
  });

  test("explicit development is quiet", () => {
    expect(checkBuildEnv({ APP_ENV: "development" })).toEqual({ appEnv: "development", errors: [], warnings: [] });
    expect(checkBuildEnv({ APP_ENV: "development", RESEND_API_KEY: "x" }).errors).toEqual([]);
  });

  test("development with a public site URL (e.g. .env.example imported in hPanel) fails", () => {
    expect(checkBuildEnv({ APP_ENV: "development", NEXT_PUBLIC_SITE_URL: PROD_URL }).errors).toHaveLength(1);
    expect(checkBuildEnv({ APP_ENV: "development", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }).errors).toEqual([]);
  });

  test("forgotten APP_ENV on a configured server fails the build", () => {
    for (const env of [
      { NEXT_PUBLIC_SITE_URL: PROD_URL },
      { RESEND_API_KEY: "x" },
      { TURNSTILE_SECRET_KEY: "x" },
      { GHL_API_TOKEN: "x" },
      { GHL_PRIVATE_TOKEN: "x" },
      { SMTP_PASS: "x" },
      { SENTRY_AUTH_TOKEN: "x" },
    ]) {
      const res = checkBuildEnv(env);
      expect(res.errors.length, JSON.stringify(env)).toBe(1);
      expect(res.errors[0]).toContain("APP_ENV is not set");
    }
    // A localhost URL is not a deployment signal.
    expect(deploymentSignals({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })).toEqual([]);
  });

  test("production and staging need a public https NEXT_PUBLIC_SITE_URL", () => {
    expect(checkBuildEnv({ APP_ENV: "production", NEXT_PUBLIC_SITE_URL: PROD_URL }).errors).toEqual([]);
    expect(checkBuildEnv({ APP_ENV: "staging", NEXT_PUBLIC_SITE_URL: STAGING_URL }).errors).toEqual([]);
    expect(checkBuildEnv({ APP_ENV: "production" }).errors[0]).toContain("NEXT_PUBLIC_SITE_URL is required");
    expect(checkBuildEnv({ APP_ENV: "production", NEXT_PUBLIC_SITE_URL: "http://www.d1sruptivos.com" }).errors).toHaveLength(1);
    expect(checkBuildEnv({ APP_ENV: "staging", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }).errors).toHaveLength(1);
    // Staging pointing to production would leak production canonicals.
    expect(checkBuildEnv({ APP_ENV: "staging", NEXT_PUBLIC_SITE_URL: PROD_URL }).errors).toHaveLength(1);
    expect(checkBuildEnv({ APP_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://d1sruptivos.com" }).warnings).toHaveLength(1);
  });

  test("invalid or contradictory values fail", () => {
    expect(checkBuildEnv({ APP_ENV: "prod" }).errors.length).toBeGreaterThan(0);
    expect(
      checkBuildEnv({ APP_ENV: "production", NEXT_PUBLIC_APP_ENV: "staging", NEXT_PUBLIC_SITE_URL: PROD_URL }).errors,
    ).toHaveLength(1);
  });

  test("Vercel (plan B) still resolves without APP_ENV", () => {
    const res = checkBuildEnv({ VERCEL_ENV: "production", NEXT_PUBLIC_SITE_URL: PROD_URL, RESEND_API_KEY: "x" });
    expect(res.appEnv).toBe("production");
    expect(res.errors).toEqual([]);
  });
});

test.describe("runtime guard (checkRuntimeEnv)", () => {
  test("no APP_ENV at runtime nor at build: error", () => {
    const res = checkRuntimeEnv({}, undefined);
    expect(res.errors).toHaveLength(1);
    // lib/quote/config.ts makes such a server refuse quotes instead of simulating them.
    expect(res.errors[0]).toContain("refuses every quote with a 503");
  });

  test("runtime without APP_ENV but built for production: falls back to the build", () => {
    expect(checkRuntimeEnv({}, "production")).toEqual({ appEnv: "production", errors: [], warnings: [] });
  });

  test("runtime and build disagree: error", () => {
    expect(checkRuntimeEnv({ APP_ENV: "staging" }, "production").errors).toHaveLength(1);
    expect(checkRuntimeEnv({ APP_ENV: "production" }, "production").errors).toEqual([]);
    expect(checkRuntimeEnv({ APP_ENV: "prd" }, "production").errors).toHaveLength(1);
  });
});

test.describe("headers and redirects per environment", () => {
  test("upgrade-insecure-requests only on deployed environments", () => {
    const csp = (env: Record<string, string>) =>
      securityHeaders(env).find((h) => h.key === "Content-Security-Policy")?.value ?? "";
    expect(csp({ APP_ENV: "production" })).toContain("upgrade-insecure-requests");
    expect(csp({ APP_ENV: "staging" })).toContain("upgrade-insecure-requests");
    expect(csp({ APP_ENV: "development" })).not.toContain("upgrade-insecure-requests");
    expect(csp({})).not.toContain("upgrade-insecure-requests");
    // Vercel Toolbar origins only on a Vercel Preview.
    expect(csp({ APP_ENV: "staging" })).not.toContain("vercel.live");
    expect(buildContentSecurityPolicy({ isDev: false, isVercelPreview: true, isHttps: true })).toContain("vercel.live");
  });

  test("apex rules come first and point to absolute www URLs", () => {
    const rules = siteRedirectRules();
    const firstGeneric = rules.findIndex((r) => r.source === "/:path*");
    expect(firstGeneric).toBeGreaterThan(0);
    for (const rule of rules.slice(0, firstGeneric + 1)) {
      expect(rule.has).toEqual([{ type: "host", value: "d1sruptivos.com" }]);
      expect(rule.destination.startsWith(PROD_URL)).toBe(true);
      expect(rule.statusCode).toBe(301);
    }
    for (const rule of rules.slice(firstGeneric + 1)) expect(rule.has).toBeUndefined();
  });
});
