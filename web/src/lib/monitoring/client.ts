/**
 * Lazy browser Sentry. CLIENT ONLY (imported by instrumentation-client.ts and
 * the error boundaries).
 *
 * The SDK (~55 KB gzip with tracing) is NOT part of the initial bundle: it is
 * fetched with a dynamic `import()` right after start-up, and only when
 * `NEXT_PUBLIC_SENTRY_DSN` is set. Without a DSN the chunk is never requested.
 * Errors thrown before the SDK finishes loading are queued and sent once it
 * is ready, so early crashes are not lost.
 */
import { getExplicitAppEnv } from "../env";
import { baseSentryOptions, resolveSentryDsn, resolveSentryEnvironment } from "./sentry";

type SentrySdk = typeof import("./sentry-sdk");

const dsn = resolveSentryDsn(process.env.NEXT_PUBLIC_SENTRY_DSN);
const MAX_EARLY_ERRORS = 10;

let loading: Promise<SentrySdk | null> | null = null;
let loaded: SentrySdk | null = null;

/** Starts loading + initializing the SDK once. `null` when disabled. */
export function loadSentry(): Promise<SentrySdk | null> | null {
  if (!dsn || typeof window === "undefined") return null;
  if (loading) return loading;

  const early: unknown[] = [];
  const onError = (event: ErrorEvent) => {
    if (early.length < MAX_EARLY_ERRORS) early.push(event.error ?? event.message);
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    if (early.length < MAX_EARLY_ERRORS) early.push(event.reason);
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);

  loading = import("./sentry-sdk")
    .then((sdk) => {
      // NEXT_PUBLIC_APP_ENV is inlined at build time (next.config.ts derives
      // it from APP_ENV); "local" when the build did not declare one.
      sdk.init(baseSentryOptions(dsn, resolveSentryEnvironment(getExplicitAppEnv() ?? undefined)));
      loaded = sdk;
      return sdk;
    })
    .catch(() => null)
    .then((sdk) => {
      // From here on the SDK's own global handlers take over.
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      if (sdk) for (const error of early.splice(0)) sdk.captureException(error);
      return sdk;
    });
  return loading;
}

/** Reports an error caught by an error boundary. No-op without DSN. */
export function captureClientException(error: unknown): void {
  void loadSentry()?.then((sdk) => sdk?.captureException(error));
}

/** Navigation spans (sampled traces); ignored until the SDK is loaded. */
export function onSentryRouterTransitionStart(
  href: string,
  navigationType: "push" | "replace" | "traverse",
): void {
  loaded?.captureRouterTransitionStart(href, navigationType);
}
