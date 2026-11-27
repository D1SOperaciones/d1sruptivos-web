/**
 * Optional Upstash Redis client (REST, works on Vercel Functions). SERVER ONLY.
 * Returns `null` when UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are not
 * set; callers then fall back to in-memory state.
 */
import { Redis } from "@upstash/redis";

/** Per-command timeout for Upstash REST calls. */
export const REDIS_TIMEOUT_MS = 1500;

/**
 * Bounded requests: the SDK default is 5 retries with exponential backoff
 * and no timeout, so a hung Upstash could keep the function alive until the
 * platform limit. Callers already fall back to memory / fail open on errors.
 */
export const REDIS_REQUEST_LIMITS = {
  signal: () => AbortSignal.timeout(REDIS_TIMEOUT_MS),
  retry: { retries: 1, backoff: () => 100 },
} as const;

let client: Redis | null | undefined;

export function getRedis(): Redis | null {
  if (client !== undefined) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  client = url && token ? new Redis({ url, token, ...REDIS_REQUEST_LIMITS }) : null;
  return client;
}
