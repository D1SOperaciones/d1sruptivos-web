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

/**
 * Reads the request body as UTF-8 text, aborting as soon as it exceeds
 * `limit` bytes (does not trust Content-Length alone: chunked bodies are
 * counted while streaming). Returns `null` when too large.
 */
export async function readBodyWithLimit(request: Request, limit: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) return null;
  if (!request.body) return "";

  const reader = request.body.getReader();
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

/**
 * Same-origin guard (CSRF defense in depth). Browsers always send `Origin`
 * on cross-site POSTs; if present it must match the host serving the API.
 * Requests without `Origin` (curl, server-to-server) are not CSRF vectors and
 * are still subject to every other check.
 */
export function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
