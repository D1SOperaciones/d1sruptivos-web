/**
 * Deployment environment, independent of the hosting provider.
 *
 * Production runs on Hostinger (Node.js), so Vercel's system variables are
 * not available there: set `APP_ENV` (server) and `NEXT_PUBLIC_APP_ENV`
 * (client bundle, inlined at build time) explicitly on each environment.
 * Vercel stays as plan B, so `VERCEL_ENV` is still honoured as a fallback.
 * Anything unknown resolves to "development" (the safe default: no
 * indexing, no strict provider checks).
 */
export type AppEnv = "production" | "staging" | "development";

function parse(value: string | undefined): AppEnv | null {
  return value === "production" || value === "staging" || value === "development" ? value : null;
}

export function getAppEnv(): AppEnv {
  const explicit = parse(process.env.APP_ENV) ?? parse(process.env.NEXT_PUBLIC_APP_ENV);
  if (explicit) return explicit;
  if (process.env.VERCEL_ENV === "production") return "production";
  if (process.env.VERCEL_ENV === "preview") return "staging";
  return "development";
}

export const isProduction = (): boolean => getAppEnv() === "production";
export const isStaging = (): boolean => getAppEnv() === "staging";
/** Deployed environments (production or staging): real providers, fail closed. */
export const isDeployed = (): boolean => getAppEnv() !== "development";
