/**
 * Submission de-duplication without a database. SERVER ONLY.
 *
 * The client generates one UUID per form instance (`idempotencyKey`) and
 * reuses it on every retry. Here we "claim" the key before doing any work:
 *  - new key        -> claimed as `pending`, the request proceeds;
 *  - `done` key     -> the lead was already delivered: answer success again
 *                      without sending anything;
 *  - `pending` key  -> another request with the same key is in flight: 409;
 *  - on failure     -> the claim is released so a retry can go through.
 *
 * Storage:
 *  - Upstash Redis when configured (`SET NX EX`, shared by every instance);
 *  - otherwise an in-memory map with TTL (best effort: per server instance,
 *    lost on restart / cold start). If Redis errors, we fall back to memory
 *    for that request.
 * Second safety net (GHL API path): an open opportunity of the same contact
 * created in the last 24 h is reused instead of creating another one
 * (lib/quote/ghl-api.ts), even across instances.
 */
import { getRedis } from "./redis";

const TTL_MS = 24 * 60 * 60 * 1000;
const TTL_S = TTL_MS / 1000;
const PENDING_TTL_S = 120; // a crashed request must not lock the key for 24 h
const MAX_ENTRIES = 5000;
const PREFIX = "d1s:quote:idem:";

type State = "pending" | "done";
const memory = new Map<string, { state: State; expiresAt: number }>();

function sweep(now: number): void {
  for (const [key, entry] of memory) {
    if (entry.expiresAt <= now) memory.delete(key);
  }
  while (memory.size > MAX_ENTRIES) {
    const oldest = memory.keys().next().value;
    if (oldest === undefined) break;
    memory.delete(oldest);
  }
}

export type ClaimResult = "claimed" | "duplicate-done" | "duplicate-pending";

function claimInMemory(key: string): ClaimResult {
  const now = Date.now();
  sweep(now);
  const existing = memory.get(key);
  if (existing && existing.expiresAt > now) {
    return existing.state === "done" ? "duplicate-done" : "duplicate-pending";
  }
  memory.set(key, { state: "pending", expiresAt: now + PENDING_TTL_S * 1000 });
  return "claimed";
}

export async function claimSubmission(key: string): Promise<ClaimResult> {
  const redis = getRedis();
  if (redis) {
    try {
      const set = await redis.set(PREFIX + key, "pending", { nx: true, ex: PENDING_TTL_S });
      if (set === "OK") return "claimed";
      const state = await redis.get<string>(PREFIX + key);
      if (state === "done") return "duplicate-done";
      if (state === "pending") return "duplicate-pending";
      // Expired between SET and GET: try once more.
      const retry = await redis.set(PREFIX + key, "pending", { nx: true, ex: PENDING_TTL_S });
      return retry === "OK" ? "claimed" : "duplicate-pending";
    } catch {
      return claimInMemory(key);
    }
  }
  return claimInMemory(key);
}

export async function completeSubmission(key: string): Promise<void> {
  memory.set(key, { state: "done", expiresAt: Date.now() + TTL_MS });
  const redis = getRedis();
  if (redis) {
    try {
      await redis.set(PREFIX + key, "done", { ex: TTL_S });
    } catch {
      // Memory entry above still protects this instance.
    }
  }
}

export async function releaseSubmission(key: string): Promise<void> {
  memory.delete(key);
  const redis = getRedis();
  if (redis) {
    try {
      await redis.del(PREFIX + key);
    } catch {
      // Pending TTL (120 s) releases it anyway.
    }
  }
}
