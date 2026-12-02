/**
 * Browser error monitoring (Sentry). Runs before hydration.
 *
 * Without `NEXT_PUBLIC_SENTRY_DSN` nothing is loaded: no SDK chunk, no
 * requests, no logs. With it, the SDK is fetched lazily (off the critical
 * path, see lib/monitoring/client.ts) and sends events to the same-origin
 * tunnel `/monitoring` (next.config.ts), never straight to sentry.io.
 * No Session Replay. See docs/monitoreo.md.
 */
import { loadSentry, onSentryRouterTransitionStart } from "@/lib/monitoring/client";
import { applySentryInjectedValues } from "@/lib/monitoring/injected-values";

// Values Sentry's build loader used to inject (tunnel path, route manifest;
// see lib/monitoring/sentry-build.ts). Must run before the SDK initializes.
applySentryInjectedValues(process.env.SENTRY_INJECTED_CLIENT_VALUES);
void loadSentry();

export const onRouterTransitionStart = onSentryRouterTransitionStart;
