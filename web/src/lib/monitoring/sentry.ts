/**
 * Shared Sentry settings for the browser, Node.js and Edge runtimes.
 *
 * Isomorphic on purpose (no secrets, no server-only imports): it is bundled
 * into `instrumentation-client.ts` too. Setup guide: docs/monitoreo.md.
 *
 * Privacy rules (the site collects quote leads, so this matters):
 *  - No DSN -> Sentry is never initialized: no requests, no warnings.
 *  - `dataCollection` is fully restrictive (SDK v11 replaced `sendDefaultPii`
 *    and collects EVERYTHING by default): no IP / user info, no cookies, no
 *    request or response bodies (the /cotizar body has email and phone), no
 *    query strings, no local variables.
 *  - `beforeSend` / `beforeBreadcrumb` scrub e-mail addresses and phone-like
 *    numbers from messages and strip query strings from URLs, as a second
 *    layer in case some code path forgets the rules above.
 *  - No Session Replay, no user feedback widget, no cookies or local storage.
 */
import type { Breadcrumb, BrowserOptions, ErrorEvent } from "@sentry/nextjs";

type DataCollection = NonNullable<BrowserOptions["dataCollection"]>;

/** Same-origin path the browser SDK posts envelopes to (see next.config.ts). */
export const SENTRY_TUNNEL_ROUTE = "/monitoring";

/** Fraction of page loads / requests that send a performance trace. */
export const SENTRY_TRACES_SAMPLE_RATE = 0.1;

/** `https://<publicKey>@<host>/<projectId>`: the only shape Sentry issues. */
const DSN_PATTERN = /^https:\/\/[A-Za-z0-9]+@[A-Za-z0-9.-]+(?::\d+)?\/\d+$/;

/** Returns the DSN when it is a well-formed Sentry DSN, otherwise `null`. */
export function resolveSentryDsn(value: string | undefined): string | null {
  const dsn = value?.trim();
  return dsn && DSN_PATTERN.test(dsn) ? dsn : null;
}

/**
 * Sentry `environment`: the declared app environment (`production` /
 * `staging` / `development`, see src/lib/env.ts), or `local` when none was
 * declared (local dev, E2E).
 */
export function resolveSentryEnvironment(appEnv: string | undefined): string {
  const env = appEnv?.trim();
  return env ? env : "local";
}

/**
 * Equivalent of the old `sendDefaultPii: false`, but stricter: nothing about
 * the visitor or the request payload leaves the app.
 */
export const SENTRY_DATA_COLLECTION: DataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: ["user-agent", "content-type"] }, response: false },
  httpBodies: [],
  urlQueryParams: false,
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  graphQL: { document: false, variables: false },
  queues: false,
  stackFrameVariables: false,
};

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// 8+ digits, optionally separated by spaces, dots, dashes or parentheses, and
// not glued to letters / dashes (so UUID groups like the quote reference
// survive). No lookbehind: it is a parse error in older Safari.
const PHONE_PATTERN = /(^|[^\w-])(\+?\d(?:[\s().-]*\d){7,})(?![\w-])/g;

// UUIDs (the quote reference) are kept verbatim: they are not PII and a
// digit-only group must not be mistaken for a phone number.
const UUID_SPLIT = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

/** Masks e-mail addresses and phone-like digit runs inside free text. */
export function scrubText(text: string): string {
  return text
    .split(UUID_SPLIT)
    .map((part, i) =>
      i % 2 === 1 ? part : part.replace(EMAIL_PATTERN, "[email]").replace(PHONE_PATTERN, "$1[phone]"),
    )
    .join("");
}

/** Drops the query string and fragment of a URL (absolute or relative). */
export function stripQuery(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrubText(value);
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) out[key] = scrubValue(item, depth + 1);
  return out;
}

/** `beforeSend` for every runtime: last line of defense against PII. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.query_string;
    if (event.request.url) event.request.url = stripQuery(event.request.url);
  }
  if (event.message) event.message = scrubText(event.message);
  if (event.logentry?.message) event.logentry.message = scrubText(event.logentry.message);
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = scrubText(exception.value);
  }
  if (event.extra) event.extra = scrubValue(event.extra) as ErrorEvent["extra"];
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb);
  return event;
}

/**
 * `beforeBreadcrumb`: no query strings in navigation / fetch URLs, and console
 * breadcrumbs keep only their (scrubbed) text: the raw `arguments` would carry
 * whole logged objects.
 */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (breadcrumb.message) breadcrumb.message = scrubText(breadcrumb.message);
  if (breadcrumb.category === "console" && breadcrumb.data) delete breadcrumb.data.arguments;
  const data = breadcrumb.data;
  if (data) {
    for (const key of ["url", "from", "to"] as const) {
      const value = data[key];
      if (typeof value === "string") data[key] = stripQuery(value);
    }
  }
  return breadcrumb;
}

/** Options shared by `Sentry.init` in the three runtimes. */
export function baseSentryOptions(dsn: string, environment: string) {
  return {
    dsn,
    environment,
    tracesSampleRate: SENTRY_TRACES_SAMPLE_RATE,
    dataCollection: SENTRY_DATA_COLLECTION,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  };
}
