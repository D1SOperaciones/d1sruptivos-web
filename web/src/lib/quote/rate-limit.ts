/**
 * Per-IP rate limits for POST /api/quote. SERVER ONLY. Two buckets:
 *
 * - "submission": 5 per hour. Only counts requests that passed validation,
 *   the bot signals and Turnstile and are not a duplicate of an earlier
 *   submission, so a prospect who mistypes a field, lets the Turnstile token
 *   expire or retries the same submission does not use up the quota (nor
 *   does everyone else behind the same office NAT).
 * - "attempt": 30 per hour, checked first on every request. A cheap flood
 *   guard so a client sending garbage cannot make the server call Turnstile
 *   siteverify without limit.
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
 * The IP is never stored in clear: the key is a truncated SHA-256 hash of
 * `rateLimitSubject(ip)` (IPv6 is limited per /64).
 */
import { isIP } from "node:net";
import { Ratelimit } from "@upstash/ratelimit";
import { getRedis } from "./redis";

export const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
export const RATE_LIMITS = { submission: 5, attempt: 30 } as const;
export type RateLimitBucket = keyof typeof RATE_LIMITS;
/** Valid submissions per IP and hour (the limit prospects can notice). */
export const RATE_LIMIT_MAX = RATE_LIMITS.submission;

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

function memoryLimit(key: string, max: number, now: number): RateLimitResult {
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const hits = (memory.get(key) ?? []).filter((t) => t > windowStart);
  if (hits.length >= max) {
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

const upstashLimiters = new Map<RateLimitBucket, Ratelimit | null>();

function getUpstashLimiter(bucket: RateLimitBucket): Ratelimit | null {
  const cached = upstashLimiters.get(bucket);
  if (cached !== undefined) return cached;
  const redis = getRedis();
  const limiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(RATE_LIMITS[bucket], "1 h"),
        // The submission bucket keeps the historical prefix.
        prefix: bucket === "submission" ? "d1s:quote:rl" : `d1s:quote:rl:${bucket}`,
        timeout: 2000,
        analytics: false,
      })
    : null;
  upstashLimiters.set(bucket, limiter);
  return limiter;
}

export function isUpstashConfigured(): boolean {
  return getRedis() !== null;
}

async function hashIp(ip: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`d1s-quote:${ip}`));
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function checkRateLimit(
  ip: string,
  bucket: RateLimitBucket = "submission",
): Promise<RateLimitResult> {
  const key = await hashIp(rateLimitSubject(ip));
  const limiter = getUpstashLimiter(bucket);
  if (!limiter) return memoryLimit(`${bucket}:${key}`, RATE_LIMITS[bucket], Date.now());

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
 * Client IP, taken from `X-Forwarded-For` counting TRUSTED_PROXY_HOPS from the
 * right: each trusted proxy appends the address it received the connection
 * from, so the right-most entries cannot be forged by the visitor (anything a
 * client sends ends up on the left). `X-Real-IP` is ignored: its origin is
 * undocumented on Hostinger and a client can send it.
 *
 * TRUSTED_PROXY_HOPS (server env): 1 by default (Hostinger web proxy), 2 with
 * the Hostinger CDN enabled. Only an integer from 1 to 5 is accepted;
 * anything else ("2abc", "0", "-1") falls back to 1 and warns once. Verify
 * the value in staging before launch (docs/deploy-hostinger.md, "IP real").
 * Turnstile stays the hard gate.
 *
 * The selected entry must be a valid IP (ports, IPv6 brackets and zone ids
 * are stripped, IPv4-mapped IPv6 is unmapped). Otherwise the result is
 * "unknown": shared rate-limit bucket, no `remoteip` for Turnstile and no IP
 * for Meta CAPI. The handler passes the SAME value to the rate limit,
 * Turnstile and Meta CAPI (lib/quote/handler.ts).
 */
export const DEFAULT_TRUSTED_PROXY_HOPS = 1;
export const MAX_TRUSTED_PROXY_HOPS = 5;

/** `null` when the value is set but invalid. */
export function parseTrustedProxyHops(raw: string | undefined): number | null {
  const value = raw?.trim();
  if (!value) return DEFAULT_TRUSTED_PROXY_HOPS;
  if (!/^\d{1,2}$/.test(value)) return null;
  const parsed = Number(value);
  return parsed >= 1 && parsed <= MAX_TRUSTED_PROXY_HOPS ? parsed : null;
}

let warnedInvalidHops = false;

function trustedProxyHops(): number {
  const parsed = parseTrustedProxyHops(process.env.TRUSTED_PROXY_HOPS);
  if (parsed !== null) return parsed;
  if (!warnedInvalidHops) {
    warnedInvalidHops = true;
    console.warn(
      `[quote] TRUSTED_PROXY_HOPS must be an integer from 1 to ${MAX_TRUSTED_PROXY_HOPS}; using ${DEFAULT_TRUSTED_PROXY_HOPS}.`,
    );
  }
  return DEFAULT_TRUSTED_PROXY_HOPS;
}

const IPV4_WITH_PORT = /^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/;
const BRACKETED_IPV6 = /^\[([^\]]{2,60})\](?::\d{1,5})?$/;
const IPV4_MAPPED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/;

/**
 * One `X-Forwarded-For` entry -> canonical IP string, or `null` when it is
 * not an IP address ("unknown", a hostname, garbage).
 */
export function parseForwardedIp(entry: string): string | null {
  let value = entry.trim();
  if (value.length === 0 || value.length > 64) return null;
  const bracketed = BRACKETED_IPV6.exec(value);
  const withPort = bracketed ? null : IPV4_WITH_PORT.exec(value);
  if (bracketed) value = bracketed[1];
  else if (withPort) value = withPort[1];
  value = value.toLowerCase();
  const zone = value.indexOf("%");
  if (zone !== -1) value = value.slice(0, zone);
  const mapped = IPV4_MAPPED.exec(value);
  if (mapped) value = mapped[1];
  return isIP(value) ? value : null;
}

export function getClientIp(request: Request, hops: number = trustedProxyHops()): string {
  const chain = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (chain.length === 0) return "unknown";
  // Fewer entries than hops: the left-most one was still written by a proxy.
  const index = Math.max(0, chain.length - hops);
  return parseForwardedIp(chain[index]) ?? "unknown";
}

/** Valid IPv6 address -> its 8 groups in hex, without leading zeros. */
function expandIpv6(ip: string): string[] {
  let address = ip;
  const v4Tail = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(address);
  if (v4Tail) {
    const [a, b, c, d] = v4Tail.slice(1).map(Number);
    address = `${address.slice(0, v4Tail.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = address.split("::");
  const left = head ? head.split(":") : [];
  const right = tail === undefined ? [] : tail ? tail.split(":") : [];
  const groups =
    tail === undefined
      ? left
      : [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right];
  return groups.map((group) => Number.parseInt(group, 16).toString(16));
}

/**
 * Rate-limit subject of an IP: IPv4 as is, IPv6 collapsed to its /64. A home
 * or a mobile device usually owns a whole /64, so a per-address limit could
 * be bypassed by rotating the interface id.
 */
export function rateLimitSubject(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  return `${expandIpv6(ip).slice(0, 4).join(":")}::/64`;
}
