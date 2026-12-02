/**
 * Server start-up hooks.
 *
 * 1. Deployment environment guard (src/lib/deploy-env.ts): a production
 *    server without a declared APP_ENV (or built for another environment)
 *    logs an ERROR banner on start (hPanel -> Runtime Logs) and, when Sentry
 *    is configured, reports it. It never stops the server.
 * 2. Server / Edge error monitoring (Sentry). `register` runs once per server
 *    instance; `onRequestError` reports errors thrown while rendering Server
 *    Components, in Route Handlers, Server Actions and Proxy.
 *
 * Without `NEXT_PUBLIC_SENTRY_DSN` (or with `SENTRY_DISABLE_SERVER=1`, used by
 * the E2E suite) Sentry is never initialized and both hooks are no-ops.
 * See docs/monitoreo.md and docs/deploy-hostinger.md.
 */
import * as Sentry from "@sentry/nextjs";
import { checkRuntimeEnv, formatEnvBanner } from "@/lib/deploy-env";
import { getExplicitAppEnv } from "@/lib/env";
import { applySentryInjectedValues } from "@/lib/monitoring/injected-values";
import {
  baseSentryOptions,
  resolveSentryDsn,
  resolveSentryEnvironment,
} from "@/lib/monitoring/sentry";

/** Error messages to report once Sentry is up (empty when all is fine). */
function runtimeEnvErrors(): string[] {
  if (process.env.NODE_ENV !== "production") return [];
  // `next build` may load instrumentation while prerendering; the build has
  // its own check in next.config.ts.
  if (process.env.NEXT_PHASE === "phase-production-build") return [];
  // NEXT_PUBLIC_APP_ENV is inlined here at build time: it is what this
  // build (robots.txt, headers, static pages) was generated for.
  const { errors } = checkRuntimeEnv(
    { APP_ENV: process.env.APP_ENV, VERCEL_ENV: process.env.VERCEL_ENV },
    process.env.NEXT_PUBLIC_APP_ENV,
  );
  if (errors.length > 0) console.error(formatEnvBanner("env", errors));
  return errors;
}

export function register(): void {
  // Values Sentry's build loader used to inject (lib/monitoring/sentry-build.ts).
  applySentryInjectedValues(process.env.SENTRY_INJECTED_SERVER_VALUES);
  const envErrors = runtimeEnvErrors();

  if (process.env.SENTRY_DISABLE_SERVER === "1") return;
  const raw = process.env.NEXT_PUBLIC_SENTRY_DSN;
  const dsn = resolveSentryDsn(raw);
  if (!dsn) {
    if (raw?.trim()) console.warn("[monitoring] NEXT_PUBLIC_SENTRY_DSN is not a valid Sentry DSN; Sentry is disabled.");
    return;
  }
  // Same options in the Node.js and Edge runtimes; the SDK entry point is
  // picked per runtime by the package `exports` conditions.
  Sentry.init(baseSentryOptions(dsn, resolveSentryEnvironment(getExplicitAppEnv() ?? undefined)));
  for (const message of envErrors) Sentry.captureMessage(`[env] ${message}`, "error");
}

export const onRequestError = Sentry.captureRequestError;
