/**
 * Simple in-memory sliding-window rate limiter for auth, 2FA, PIN, and reset endpoints.
 * Prevents brute-force attacks without requiring external Redis infrastructure.
 */

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

// Periodically prune expired buckets to prevent unbounded memory growth.
let lastPrune = Date.now();
function prune(now: number) {
  if (now - lastPrune < 60_000) return;
  lastPrune = now;
  for (const [k, b] of buckets) {
    if (b.resetAt <= now) buckets.delete(k);
  }
}

/**
 * Checks whether `key` has exceeded `max` attempts within `windowMs`.
 * Returns `{ allowed: true }` or `{ allowed: false, retryAfterSec }`.
 */
export function checkRateLimit(
  key: string,
  max: number,
  windowMs: number,
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();
  prune(now);

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (existing.count >= max) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
  }

  existing.count += 1;
  return { allowed: true };
}
