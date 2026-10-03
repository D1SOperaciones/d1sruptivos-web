/**
 * Per-IP rate limit for POST /api/quote: 5 requests per hour. SERVER ONLY.
 *
 * - With Upstash (UPSTASH_REDIS_REST_URL + _TOKEN): sliding window shared by
 *   every Vercel instance (`@upstash/ratelimit`).
 * - Without Upstash: in-memory sliding window, per server instance. Fine for
 *   local dev and tests. In Vercel Production it still runs (best effort) and
 *   every request logs an error so the gap is visible: Turnstile remains the
 *   hard gate there (see config.ts for the rationale).
 * - Upstash outage / timeout: fail OPEN (allow) and log. A Redis hiccup must
 *   not block real prospects; Turnstile still blocks bots.
 *
 * The IP is never stored in clear: the key is a truncated SHA-256 hash.
 */
import { Ratelimit } from "@upstash/ratelimit";
import { getRedis } from "./redis";

export const RATE_LIMIT_MAX = 5;
export const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until a new request is allowed (only meaningful when blocked). */
  retryAfterSeconds: number;
  backend: "upstash" | "memory" | "upstash-failed-open";
  /** Async work to keep alive after the response (Upstash analytics/sync). */
  pending?: Promise<unknown>;
}

const memory = new Map<string, number[]>();
const MAX_TRACKED_IPS = 10_000;

function memoryLimit(key: string, now: number): RateLimitResult {
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const hits = (memory.get(key) ?? []).filter((t) => t > windowStart);
  if (hits.length >= RATE_LIMIT_MAX) {
    memory.set(key, hits);
    const retryAfterMs = hits[0] + RATE_LIMIT_WINDOW_MS - now;
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)), backend: "memory" };
  }
  hits.push(now);
  memory.delete(key); // re-insert to keep Map order = recency
  memory.set(key, hits);
  while (memory.size > MAX_TRACKED_IPS) {
    const oldest = memory.keys().next().value;
    if (oldest === undefined) break;
    memory.delete(oldest);
  }
  return { allowed: true, retryAfterSeconds: 0, backend: "memory" };
}

let upstashLimiter: Ratelimit | null | undefined;

function getUpstashLimiter(): Ratelimit | null {
  if (upstashLimiter !== undefined) return upstashLimiter;
  const redis = getRedis();
  upstashLimiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(RATE_LIMIT_MAX, "1 h"),
        prefix: "d1s:quote:rl",
        timeout: 2000,
        analytics: false,
      })
    : null;
  return upstashLimiter;
}

export function isUpstashConfigured(): boolean {
  return getRedis() !== null;
}

async function hashIp(ip: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`d1s-quote:${ip}`));
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function checkRateLimit(ip: string): Promise<RateLimitResult> {
  const key = await hashIp(ip);
  const limiter = getUpstashLimiter();
  if (!limiter) return memoryLimit(key, Date.now());

  try {
    const res = await limiter.limit(key);
    if (res.reason === "timeout") {
      return { allowed: true, retryAfterSeconds: 0, backend: "upstash-failed-open", pending: res.pending };
    }
    return {
      allowed: res.success,
      retryAfterSeconds: Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)),
      backend: "upstash",
      pending: res.pending,
    };
  } catch {
    return { allowed: true, retryAfterSeconds: 0, backend: "upstash-failed-open" };
  }
}

/**
 * Client IP. On Vercel, `x-real-ip` / `x-forwarded-for` are set by the edge
 * and cannot be spoofed by the client. Outside Vercel (local `next start`)
 * they are client-controlled: acceptable for dev/tests only.
 *
 * TODO(infra): production moves to Hostinger. Until infra-devops confirms
 * which header its proxy sets (and that it OVERWRITES, not appends to, any
 * value sent by the client), the per-IP rate limit and the IP sent to
 * Turnstile / Meta CAPI can be spoofed there by sending `X-Real-IP` or
 * `X-Forwarded-For`. Turnstile stays the hard gate. Fix: read only the
 * header Hostinger guarantees (or the right-most trusted hop of XFF).
 */
export function getClientIp(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);
  return "unknown";
}
