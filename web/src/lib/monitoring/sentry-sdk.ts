/**
 * The only browser Sentry APIs the site uses. Loaded lazily by client.ts.
 *
 * A dynamic `import("@sentry/nextjs")` keeps EVERY export (Replay, Feedback,
 * ...) and is ~150 KB gzip; re-exporting just these lets the bundler
 * tree-shake the rest.
 */
export { captureException, captureRouterTransitionStart, init } from "@sentry/nextjs";
