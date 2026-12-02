/**
 * Sets the globals Sentry's build loader used to prepend to the
 * instrumentation files (see sentry-build.ts). Call it first thing, with the
 * env string read literally (`process.env.SENTRY_INJECTED_…`) so the build
 * inlines it.
 */
export function applySentryInjectedValues(raw: string | undefined): void {
  if (!raw) return;
  try {
    const values: unknown = JSON.parse(raw);
    if (typeof values === "object" && values !== null) Object.assign(globalThis, values);
  } catch {
    // Malformed value: Sentry keeps working, only without the tunnel/route data.
  }
}
