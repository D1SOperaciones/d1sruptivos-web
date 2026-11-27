/**
 * Deployment environment, independent of the hosting provider.
 *
 * Production runs on Hostinger (Node.js), so Vercel's system variables are
 * not available there: set `APP_ENV` (server) on each environment.
 * `NEXT_PUBLIC_APP_ENV` (client bundle, inlined at build time) is derived
 * from `APP_ENV` by next.config.ts when it is not set explicitly.
 * Vercel stays as plan B, so `VERCEL_ENV` / `NEXT_PUBLIC_VERCEL_ENV` are
 * still honoured as a fallback. Anything unknown resolves to "development"
 * (the safe default: no indexing, no strict provider checks).
 *
 * Forgetting `APP_ENV` on a deployed server is guarded by
 * src/lib/deploy-env.ts (build fails / loud runtime error). See
 * docs/deploy-hostinger.md.
 *
 * No imports on purpose: next.config.ts loads this file outside the app's
 * path aliases.
 */
export type AppEnv = "production" | "staging" | "development";

/** The variables that decide the environment (all optional). */
export interface AppEnvSource {
  APP_ENV?: string;
  NEXT_PUBLIC_APP_ENV?: string;
  VERCEL_ENV?: string;
  NEXT_PUBLIC_VERCEL_ENV?: string;
}

export function parseAppEnv(value: string | undefined): AppEnv | null {
  const v = value?.trim();
  return v === "production" || v === "staging" || v === "development" ? v : null;
}

/**
 * Environment declared explicitly (`APP_ENV`, `NEXT_PUBLIC_APP_ENV`) or by
 * Vercel. `null` when nothing says where we run: callers treat that as
 * "development", but it is also the signal that a deployed server is
 * misconfigured.
 */
export function resolveExplicitAppEnv(source: AppEnvSource): AppEnv | null {
  const explicit = parseAppEnv(source.APP_ENV) ?? parseAppEnv(source.NEXT_PUBLIC_APP_ENV);
  if (explicit) return explicit;
  const vercel = source.VERCEL_ENV ?? source.NEXT_PUBLIC_VERCEL_ENV;
  if (vercel === "production") return "production";
  if (vercel === "preview") return "staging";
  return null;
}

/** Pure version of `getAppEnv()` for code that receives the env as a value. */
export function resolveAppEnv(source: AppEnvSource): AppEnv {
  return resolveExplicitAppEnv(source) ?? "development";
}

// Each variable is read with a literal `process.env.NAME` so Next.js can
// inline the NEXT_PUBLIC_* ones in client bundles (never pass `process.env`
// as an object from client code).
function currentSource(): AppEnvSource {
  return {
    APP_ENV: process.env.APP_ENV,
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
    VERCEL_ENV: process.env.VERCEL_ENV,
    NEXT_PUBLIC_VERCEL_ENV: process.env.NEXT_PUBLIC_VERCEL_ENV,
  };
}

export function getAppEnv(): AppEnv {
  return resolveAppEnv(currentSource());
}

/** Like `getAppEnv()` but `null` when the environment was not declared. */
export function getExplicitAppEnv(): AppEnv | null {
  return resolveExplicitAppEnv(currentSource());
}

export const isProduction = (): boolean => getAppEnv() === "production";
export const isStaging = (): boolean => getAppEnv() === "staging";
/** Deployed environments (production or staging): real providers, fail closed. */
export const isDeployed = (): boolean => getAppEnv() !== "development";
