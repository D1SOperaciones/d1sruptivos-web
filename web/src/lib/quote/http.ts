/**
 * Small HTTP helpers for POST /api/quote. SERVER ONLY.
 */
import type { QuoteFieldErrors } from "@/lib/quote-schema";

export type QuoteErrorCode =
  | "invalid_request"
  | "validation_failed"
  | "unsupported_media_type"
  | "payload_too_large"
  | "forbidden_origin"
  | "in_progress"
  | "rate_limited"
  | "verification_failed"
  | "service_unavailable"
  | "delivery_failed";

export interface QuoteSuccessBody {
  ok: true;
  /** Present only in fallback mode (no provider keys): nothing was sent. */
  simulated?: true;
  duplicate?: true;
}

export interface QuoteErrorBody {
  ok: false;
  error: QuoteErrorCode;
  message: string;
  fieldErrors?: QuoteFieldErrors;
}

const NO_STORE = { "Cache-Control": "no-store" } as const;

export function jsonOk(body: QuoteSuccessBody): Response {
  return Response.json(body, { status: 200, headers: NO_STORE });
}

export function jsonError(
  status: number,
  error: QuoteErrorCode,
  message: string,
  extra?: { fieldErrors?: QuoteFieldErrors; headers?: Record<string, string> },
): Response {
  const body: QuoteErrorBody = { ok: false, error, message };
  if (extra?.fieldErrors) body.fieldErrors = extra.fieldErrors;
  return Response.json(body, { status, headers: { ...NO_STORE, ...extra?.headers } });
}

/** Anything with a body stream and headers: `Request` or `Response`. */
interface BodySource {
  headers: Headers;
  body: ReadableStream<Uint8Array> | null;
}

/**
 * Reads a request (or provider response) body as UTF-8 text, aborting as
 * soon as it exceeds `limit` bytes (does not trust Content-Length alone:
 * chunked bodies are counted while streaming). Returns `null` when too large.
 */
export async function readBodyWithLimit(source: BodySource, limit: number): Promise<string | null> {
  const declared = Number(source.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) {
    await source.body?.cancel().catch(() => {});
    return null;
  }
  if (!source.body) return "";

  const reader = source.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  // `fatal: true` rejects invalid UTF-8 instead of silently replacing it.
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** Thrown by `readJsonWithLimit`; `reason` is safe to log. */
export class ResponseBodyError extends Error {
  constructor(readonly reason: "too large" | "invalid JSON") {
    super(`provider response ${reason}`);
    this.name = "ResponseBodyError";
  }
}

/**
 * Parses a provider response as JSON without buffering more than `limit`
 * bytes (a compromised or misbehaving upstream cannot exhaust memory).
 * Network / timeout / invalid UTF-8 errors while reading propagate unchanged.
 */
export async function readJsonWithLimit(res: Response, limit: number): Promise<unknown> {
  const text = await readBodyWithLimit(res, limit);
  if (text === null) throw new ResponseBodyError("too large");
  try {
    return JSON.parse(text);
  } catch {
    throw new ResponseBodyError("invalid JSON");
  }
}

/** First value of a header that proxies may send as a comma-separated list. */
function firstHeaderValue(value: string | null): string | null {
  const first = value?.split(",")[0]?.trim().toLowerCase();
  return first ? first : null;
}

/**
 * Same-origin guard (CSRF defense in depth). Browsers always send `Origin`
 * on cross-site POSTs; if present, its host must be one of:
 *  - the host the request was addressed to: the first `X-Forwarded-Host`
 *    value (proxies may append more) or, without it, `Host`;
 *  - an extra trusted origin, i.e. the public site (`SITE_URL` and its
 *    www / apex twin). This keeps the form working when the Hostinger proxy
 *    rewrites `Host` to its internal upstream (e.g. `localhost:3000`) and
 *    sends no `X-Forwarded-Host`, which would otherwise answer 403 to every
 *    real visitor.
 * Matching is exact (scheme + host + port for the trusted origins), so a
 * look-alike domain never passes. Requests without `Origin` (curl,
 * server-to-server) are not CSRF vectors and still face every other check.
 */
export function isAllowedOrigin(request: Request, trustedOrigins: readonly string[] = []): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (trustedOrigins.includes(parsed.origin)) return true;
  const host =
    firstHeaderValue(request.headers.get("x-forwarded-host")) ??
    firstHeaderValue(request.headers.get("host"));
  return host !== null && parsed.host === host;
}

/**
 * `siteUrl`'s origin plus its www / apex twin (the twin 301-redirects to the
 * canonical host, but a tab opened before the redirect can still post).
 */
export function siteOrigins(siteUrl: string): string[] {
  const url = new URL(siteUrl);
  const host = url.host.toLowerCase();
  const twin = host.startsWith("www.") ? host.slice(4) : `www.${host}`;
  return [`${url.protocol}//${host}`, `${url.protocol}//${twin}`];
}
