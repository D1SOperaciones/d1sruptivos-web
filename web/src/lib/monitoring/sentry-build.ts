/**
 * Build-time helper for next.config.ts: keeps Sentry's Turbopack loaders out
 * of the build.
 *
 * Why: Turbopack runs webpack loaders and PostCSS in Node.js workers. On
 * Hostinger's shared hosting the default child-process pool is killed, so
 * next.config.ts selects `turbopackPluginRuntimeStrategy: "workerThreads"`.
 * In that mode Turbopack 16.3 can hand a job to a worker of the wrong kind
 * when more than one kind exists (seen in CI: PostCSS received
 * instrumentation.ts and Sentry's loader received globals.css). With
 * Sentry's loaders gone only the PostCSS worker remains, so a mix-up is
 * impossible.
 *
 * What Sentry's `valueInjectionLoader` did: prepend
 * `globalThis[key] = value` to instrumentation-client.ts and
 * instrumentation.ts. The values matter: `_sentryRewritesTunnelPath` makes
 * the browser SDK post to the same-origin tunnel `/monitoring` (the CSP
 * only allows `connect-src 'self'`). Here they are moved to build-time
 * `env` strings, and `applySentryInjectedValues` (injected-values.ts) sets
 * the same globals at the top of both instrumentation files.
 *
 * Any other Sentry rule (build-time instrumentation of node_modules
 * packages, unused here) is dropped as well.
 */
import type { NextConfig } from "next";

type TurbopackConfig = NonNullable<NextConfig["turbopack"]>;
type TurbopackRules = NonNullable<TurbopackConfig["rules"]>;

/** Env names inlined at build time; read in src/instrumentation*.ts. */
export const SENTRY_CLIENT_VALUES_ENV = "SENTRY_INJECTED_CLIENT_VALUES";
export const SENTRY_SERVER_VALUES_ENV = "SENTRY_INJECTED_SERVER_VALUES";

type Values = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSentryLoaderPath(path: string): boolean {
  return /[\\/]@sentry[\\/]/.test(path);
}

/** Loader entries of a rule collection (all shapes Next.js accepts). */
function loaderEntries(collection: unknown): unknown[] {
  const items = Array.isArray(collection) ? collection : [collection];
  return items.flatMap((item) =>
    isRecord(item) && Array.isArray(item.loaders) ? item.loaders : [item],
  );
}

function loaderPath(entry: unknown): string | null {
  if (typeof entry === "string") return entry;
  if (isRecord(entry) && typeof entry.loader === "string") return entry.loader;
  return null;
}

/** `options.values` of a Sentry valueInjectionLoader entry, else null. */
function injectedValues(entry: unknown): Values | null {
  const path = loaderPath(entry);
  if (!path || !/valueInjectionLoader/.test(path)) return null;
  if (!isRecord(entry) || !isRecord(entry.options) || !isRecord(entry.options.values)) return null;
  return entry.options.values;
}

export function moveSentryLoadersToEnv(config: NextConfig): NextConfig {
  const rules = config.turbopack?.rules;
  if (!rules) return config;

  const kept: TurbopackRules = {};
  let clientValues: Values | null = null;
  let serverValues: Values | null = null;

  for (const [matcher, collection] of Object.entries(rules)) {
    const entries = loaderEntries(collection);
    const sentry = entries.filter((entry) => {
      const path = loaderPath(entry);
      return path !== null && isSentryLoaderPath(path);
    });
    if (sentry.length === 0) {
      kept[matcher] = collection;
      continue;
    }
    if (sentry.length !== entries.length) {
      throw new Error(`[sentry-build] Turbopack rule "${matcher}" mixes Sentry and other loaders; split it.`);
    }
    for (const entry of sentry) {
      const values = injectedValues(entry);
      if (!values) continue;
      if (matcher.includes("instrumentation-client")) clientValues = values;
      else if (matcher.includes("instrumentation")) serverValues = values;
      else throw new Error(`[sentry-build] Unexpected Sentry value injection rule "${matcher}".`);
    }
  }

  // The tunnel is what keeps browser events same-origin: fail the build
  // rather than ship a client that posts straight to sentry.io.
  if (!clientValues || typeof clientValues._sentryRewritesTunnelPath !== "string") {
    throw new Error("[sentry-build] Sentry tunnel path not found in the Turbopack rules (did @sentry/nextjs change?).");
  }

  return {
    ...config,
    turbopack: { ...config.turbopack, rules: kept },
    env: {
      ...config.env,
      [SENTRY_CLIENT_VALUES_ENV]: JSON.stringify(clientValues),
      ...(serverValues ? { [SENTRY_SERVER_VALUES_ENV]: JSON.stringify(serverValues) } : {}),
    },
  };
}
