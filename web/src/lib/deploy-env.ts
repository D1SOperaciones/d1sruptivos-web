/**
 * Safeguards against a misconfigured deployment environment.
 *
 * The risk: on Hostinger nothing sets the environment for us. If `APP_ENV`
 * is forgotten, `getAppEnv()` falls back to "development" and production
 * would silently (a) tell Google not to crawl it (robots.txt Disallow) and
 * (b) run /cotizar with simulated providers. The layers below close it; on
 * top of them, lib/quote/config.ts (`deploymentEnvProblem`) makes such a
 * server answer 503 on /cotizar instead of simulating:
 *
 *  1. BUILD (`checkBuildEnv`, called from next.config.ts during
 *     `next build`): fails the build on contradictory or incomplete values,
 *     and when `APP_ENV` is missing but the build clearly targets a server
 *     (a public https NEXT_PUBLIC_SITE_URL or provider secrets are present).
 *     A failed build on Hostinger keeps the previous version online.
 *     Plain local / CI test builds (no secrets) only get a loud warning.
 *  2. RUNTIME (`checkRuntimeEnv`, called from instrumentation.ts at server
 *     start): logs an ERROR banner (visible in hPanel -> Runtime Logs and
 *     reported to Sentry when configured) if a production server starts
 *     without a declared environment, or with a different one than it was
 *     built for. It never crashes the server: a down site is worse.
 *  3. DEPLOY CHECK (.github/workflows/deploy-check.yml): after each push to
 *     main / develop and on a schedule, checks the live robots.txt and
 *     X-Robots-Tag of production and staging.
 *
 * No imports with path aliases: loaded by next.config.ts.
 */
import { APEX_HOST, PRODUCTION_SITE_URL } from "./domains";
import { parseAppEnv, resolveExplicitAppEnv, type AppEnv } from "./env";

export type EnvRecord = Readonly<Record<string, string | undefined>>;

export interface EnvCheckResult {
  /** Resolved environment, `null` when not declared at all. */
  appEnv: AppEnv | null;
  errors: string[];
  warnings: string[];
}

/** Secrets that only a real deployment has. Their presence = "deploying". */
const DEPLOY_SECRET_KEYS = [
  "RESEND_API_KEY",
  "SMTP_PASS",
  "TURNSTILE_SECRET_KEY",
  "UPSTASH_REDIS_REST_URL",
  "META_CAPI_ACCESS_TOKEN",
  "SENTRY_AUTH_TOKEN",
] as const;
/** Any GoHighLevel credential (webhook URL, API token, location id...). */
const DEPLOY_SECRET_PREFIXES = ["GHL_"] as const;

function present(env: EnvRecord, key: string): boolean {
  return Boolean(env[key]?.trim());
}

function hostOf(value: string | undefined): { protocol: string; hostname: string } | null {
  try {
    const url = new URL((value ?? "").trim());
    return { protocol: url.protocol, hostname: url.hostname.toLowerCase() };
  } catch {
    return null;
  }
}

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname.endsWith(".local");
}

/** Names of the variables that show this build targets a real server. */
export function deploymentSignals(env: EnvRecord): string[] {
  const signals: string[] = [];
  const site = hostOf(env.NEXT_PUBLIC_SITE_URL);
  if (site && site.protocol === "https:" && !isLocalHost(site.hostname)) signals.push("NEXT_PUBLIC_SITE_URL");
  for (const key of DEPLOY_SECRET_KEYS) if (present(env, key)) signals.push(key);
  for (const key of Object.keys(env)) {
    if (DEPLOY_SECRET_PREFIXES.some((prefix) => key.startsWith(prefix)) && present(env, key)) signals.push(key);
  }
  return signals;
}

const PRODUCTION_HOSTS = new Set([new URL(PRODUCTION_SITE_URL).hostname, APEX_HOST]);

/** Validation for `next build`. Errors must stop the build. */
export function checkBuildEnv(env: EnvRecord): EnvCheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const key of ["APP_ENV", "NEXT_PUBLIC_APP_ENV"] as const) {
    if (present(env, key) && !parseAppEnv(env[key])) {
      errors.push(`${key}="${env[key]}" is not valid. Use production, staging or development.`);
    }
  }
  const server = parseAppEnv(env.APP_ENV);
  const client = parseAppEnv(env.NEXT_PUBLIC_APP_ENV);
  if (server && client && server !== client) {
    errors.push(
      `APP_ENV="${server}" and NEXT_PUBLIC_APP_ENV="${client}" differ. Remove NEXT_PUBLIC_APP_ENV (it is derived from APP_ENV) or make them equal.`,
    );
  }

  const appEnv = resolveExplicitAppEnv(env);

  if (appEnv === null) {
    const signals = deploymentSignals(env);
    if (signals.length > 0) {
      errors.push(
        `APP_ENV is not set but this build looks like a deployment (${signals.join(", ")} present). ` +
          `Without it the site would block search engines and /cotizar would run simulated. ` +
          `Set APP_ENV=production (or staging) in hPanel -> Environment variables, or APP_ENV=development for a local build.`,
      );
    } else {
      warnings.push(
        "APP_ENV is not set: building as \"development\" (robots.txt blocks crawlers, /cotizar is disabled (503) when served with `next start`). " +
          "Fine for local and CI test builds; NEVER deploy this build. Set APP_ENV=development to silence this warning.",
      );
    }
  }

  if (appEnv === "development") {
    // e.g. .env.example (APP_ENV=development) imported as-is into hPanel.
    const site = hostOf(env.NEXT_PUBLIC_SITE_URL);
    if (site && site.protocol === "https:" && !isLocalHost(site.hostname)) {
      errors.push(
        `APP_ENV=development but NEXT_PUBLIC_SITE_URL is a public URL (${env.NEXT_PUBLIC_SITE_URL?.trim()}): this looks like a deployed app. ` +
          `Use APP_ENV=production or staging there (a development build blocks search engines and simulates /cotizar).`,
      );
    }
  }

  if (appEnv === "production" || appEnv === "staging") {
    const raw = env.NEXT_PUBLIC_SITE_URL?.trim();
    const site = hostOf(raw);
    if (!raw) {
      errors.push(`NEXT_PUBLIC_SITE_URL is required when APP_ENV=${appEnv} (e.g. ${appEnv === "production" ? PRODUCTION_SITE_URL : "https://staging.d1sruptivos.com"}).`);
    } else if (!site || site.protocol !== "https:" || isLocalHost(site.hostname)) {
      errors.push(`NEXT_PUBLIC_SITE_URL="${raw}" must be a public https URL when APP_ENV=${appEnv}.`);
    } else if (appEnv === "staging" && PRODUCTION_HOSTS.has(site.hostname)) {
      errors.push(`NEXT_PUBLIC_SITE_URL points to production (${raw}) in a staging build: canonicals and the sitemap would leak the production URL. Use https://staging.d1sruptivos.com.`);
    } else if (appEnv === "production" && site.hostname === APEX_HOST) {
      warnings.push(`NEXT_PUBLIC_SITE_URL uses the apex (${raw}) but the apex 301s to ${PRODUCTION_SITE_URL}. Use the www URL.`);
    }
  }

  return { appEnv, errors, warnings };
}

/**
 * Validation at server start (production servers only). `builtAppEnv` is
 * the NEXT_PUBLIC_APP_ENV inlined at build time (robots.txt, headers and
 * static pages were generated for it).
 */
export function checkRuntimeEnv(env: EnvRecord, builtAppEnv: string | undefined): EnvCheckResult {
  const errors: string[] = [];
  const runtime = parseAppEnv(env.APP_ENV);
  const built = parseAppEnv(builtAppEnv);
  const appEnv = resolveExplicitAppEnv({ ...env, NEXT_PUBLIC_APP_ENV: builtAppEnv });

  if (appEnv === null) {
    errors.push(
      "APP_ENV is not set on this server and the build did not declare it either. " +
        "Running as \"development\": robots.txt blocks search engines and /cotizar refuses every quote with a 503 (no lead is lost silently, none is delivered). " +
        "Set APP_ENV in hPanel -> Environment variables (saving redeploys the app).",
    );
  } else if (present(env, "APP_ENV") && !runtime) {
    errors.push(`APP_ENV="${env.APP_ENV}" is not valid. Use production, staging or development.`);
  } else if (runtime && built && runtime !== built) {
    errors.push(
      `APP_ENV="${runtime}" at runtime but this build was made for "${built}" (robots.txt, headers and static pages follow the build). Redeploy so both match.`,
    );
  }
  return { appEnv, errors, warnings: [] };
}

/** Multi-line banner that stands out in hPanel Runtime Logs / CI logs. */
export function formatEnvBanner(scope: string, messages: readonly string[]): string {
  const rule = "=".repeat(78);
  return [rule, `[${scope}] DEPLOYMENT ENVIRONMENT PROBLEM`, ...messages.map((m) => `  - ${m}`), rule].join("\n");
}
