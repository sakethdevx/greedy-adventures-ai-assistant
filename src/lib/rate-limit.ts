/**
 * Fixed-window, in-memory rate limiter. Good enough for a single Vercel function instance and
 * for stopping a script from burning the free model quota; it is NOT a distributed limit
 * (each serverless instance keeps its own counters). Documented trade-off in the README.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5000;

export interface RateLimitResult {
  ok: boolean;
  retryAfterSec: number;
}

export function rateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
  now = Date.now(),
): RateLimitResult {
  if (buckets.size > MAX_BUCKETS) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    // Still too big: drop the oldest entries rather than grow without bound.
    if (buckets.size > MAX_BUCKETS) {
      for (const k of [...buckets.keys()].slice(0, buckets.size - MAX_BUCKETS)) buckets.delete(k);
    }
  }

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterSec: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  return { ok: true, retryAfterSec: 0 };
}

/**
 * Best-effort client address. On Vercel the platform sets `x-real-ip` and overwrites any
 * `x-forwarded-for` the client sent, so those are trusted first. Locally anything goes, which
 * is fine: this is a cost guard for a demo, not authentication.
 */
export function clientIp(request: Request): string {
  const h = request.headers;
  return (
    h.get("x-real-ip")?.trim() ||
    h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** A 429 response with Retry-After, shared by every route. */
export function tooManyRequests(retryAfterSec: number): Response {
  return Response.json(
    { error: "rate_limited", message: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}
