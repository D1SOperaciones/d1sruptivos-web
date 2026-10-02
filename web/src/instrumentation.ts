/**
 * Server / Edge error monitoring (Sentry). `register` runs once per server
 * instance; `onRequestError` reports errors thrown while rendering Server
 * Components, in Route Handlers, Server Actions and Proxy.
 *
 * Without `NEXT_PUBLIC_SENTRY_DSN` (or with `SENTRY_DISABLE_SERVER=1`, used by
 * the E2E suite) Sentry is never initialized and both hooks are no-ops.
 * See docs/monitoreo.md.
 */
import * as Sentry from "@sentry/nextjs";
import {
  baseSentryOptions,
  resolveSentryDsn,
  resolveSentryEnvironment,
} from "@/lib/monitoring/sentry";

export function register(): void {
  if (process.env.SENTRY_DISABLE_SERVER === "1") return;
  const raw = process.env.NEXT_PUBLIC_SENTRY_DSN;
  const dsn = resolveSentryDsn(raw);
  if (!dsn) {
    if (raw?.trim()) console.warn("[monitoring] NEXT_PUBLIC_SENTRY_DSN is not a valid Sentry DSN; Sentry is disabled.");
    return;
  }
  // Same options in the Node.js and Edge runtimes; the SDK entry point is
  // picked per runtime by the package `exports` conditions.
  Sentry.init(baseSentryOptions(dsn, resolveSentryEnvironment(process.env.VERCEL_ENV)));
}

export const onRequestError = Sentry.captureRequestError;
