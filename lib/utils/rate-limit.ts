/**
 * Simple in-memory rate limiter (per server instance). Good enough to slow down
 * password guessing; use Redis/Upstash if you run multiple instances.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function isRateLimited(key: string, limit = 5, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
    }
    return false;
  }
  bucket.count++;
  return bucket.count > limit;
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}
