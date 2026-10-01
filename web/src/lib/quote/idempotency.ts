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
 * Storage: in-memory map with TTL (best effort: per server instance, lost on
 * restart / cold start). Second safety net: Resend idempotency keys
 * (`quote-internal/<uuid>`, 24 h) prevent duplicate emails even across
 * instances.
 */

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 5000;

type State = "pending" | "done";
const memory = new Map<string, { state: State; expiresAt: number }>();

function sweep(now: number): void {
  for (const [key, entry] of memory) {
    if (entry.expiresAt <= now) memory.delete(key);
  }
  // Hard cap to bound memory: drop the oldest insertions.
  while (memory.size > MAX_ENTRIES) {
    const oldest = memory.keys().next().value;
    if (oldest === undefined) break;
    memory.delete(oldest);
  }
}

export type ClaimResult = "claimed" | "duplicate-done" | "duplicate-pending";

export async function claimSubmission(key: string): Promise<ClaimResult> {
  const now = Date.now();
  sweep(now);
  const existing = memory.get(key);
  if (existing && existing.expiresAt > now) {
    return existing.state === "done" ? "duplicate-done" : "duplicate-pending";
  }
  memory.set(key, { state: "pending", expiresAt: now + TTL_MS });
  return "claimed";
}

export async function completeSubmission(key: string): Promise<void> {
  memory.set(key, { state: "done", expiresAt: Date.now() + TTL_MS });
}

export async function releaseSubmission(key: string): Promise<void> {
  memory.delete(key);
}
