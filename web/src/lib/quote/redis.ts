/**
 * Optional Upstash Redis client (REST, works on Vercel Functions). SERVER ONLY.
 * Returns `null` when UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are not
 * set; callers then fall back to in-memory state.
 */
import { Redis } from "@upstash/redis";

let client: Redis | null | undefined;

export function getRedis(): Redis | null {
  if (client !== undefined) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  client = url && token ? new Redis({ url, token }) : null;
  return client;
}
