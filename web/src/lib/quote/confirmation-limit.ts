/**
 * Per-recipient cap for the prospect confirmation email. SERVER ONLY.
 *
 * The confirmation goes to whatever address the visitor typed, so without a
 * cap an attacker rotating IPs (and solving Turnstile) could "email bomb" a
 * victim with our confirmations, hurting the domain's sender reputation.
 * The lead itself is never affected: this only decides whether the
 * confirmation is sent.
 *
 * - Upstash configured: fixed window shared by every instance.
 * - No Upstash: in-memory window per instance (best effort).
 * - Upstash error / timeout: fail CLOSED (skip the confirmation). Losing one
 *   courtesy email is cheaper than turning a Redis outage into a relay.
 *
 * The address is never stored in clear: the key is a truncated SHA-256 hash.
 */
import { Ratelimit } from "@upstash/ratelimit";
import { getRedis } from "./redis";

export const CONFIRMATION_MAX = 2;
export const CONFIRMATION_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_TRACKED = 10_000;

const memory = new Map<string, number[]>();

function allowInMemory(key: string, now: number): boolean {
  const windowStart = now - CONFIRMATION_WINDOW_MS;
  const hits = (memory.get(key) ?? []).filter((t) => t > windowStart);
  if (hits.length >= CONFIRMATION_MAX) {
    memory.set(key, hits);
    return false;
  }
  hits.push(now);
  memory.delete(key); // re-insert to keep Map order = recency
  memory.set(key, hits);
  while (memory.size > MAX_TRACKED) {
    const oldest = memory.keys().next().value;
    if (oldest === undefined) break;
    memory.delete(oldest);
  }
  return true;
}

let limiter: Ratelimit | null | undefined;

function getLimiter(): Ratelimit | null {
  if (limiter !== undefined) return limiter;
  const redis = getRedis();
  limiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.fixedWindow(CONFIRMATION_MAX, "24 h"),
        prefix: "d1s:quote:rc",
        timeout: 1500,
        analytics: false,
      })
    : null;
  return limiter;
}

async function hashRecipient(email: string): Promise<string> {
  const data = new TextEncoder().encode(`d1s-quote-rcpt:${email.trim().toLowerCase()}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** `true` if a confirmation may be sent to `email` now (and counts it). */
export async function allowConfirmation(email: string): Promise<boolean> {
  const key = await hashRecipient(email);
  const upstash = getLimiter();
  if (!upstash) return allowInMemory(key, Date.now());
  try {
    const res = await upstash.limit(key);
    if (res.reason === "timeout") return false;
    return res.success;
  } catch {
    return false;
  }
}
