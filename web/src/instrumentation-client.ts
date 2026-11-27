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

void loadSentry();

export const onRouterTransitionStart = onSentryRouterTransitionStart;
