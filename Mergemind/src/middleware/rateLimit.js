/**
 * Lightweight, bounded sliding-window rate limiter with automatic expiry cleanup.
 */
export function createRateLimiter({
  windowMs = 60_000,
  max = 60,
  maxKeys = 10_000,
  keyFn = (req) => req.user?.id ? `user:${req.user.id}` : `ip:${req.ip || "unknown"}`,
  message = "Too many requests. Please try again shortly.",
} = {}) {
  const hits = new Map();

  const timer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) hits.delete(key);
      else hits.set(key, fresh);
    }
  }, Math.max(30_000, windowMs));
  if (typeof timer.unref === "function") timer.unref();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const cutoff = now - windowMs;
    const key = keyFn(req);

    if (!hits.has(key) && hits.size >= maxKeys) {
      // Evict oldest key to prevent memory exhaustion under key-spray attacks.
      const firstKey = hits.keys().next().value;
      if (firstKey !== undefined) hits.delete(firstKey);
    }

    const timestamps = (hits.get(key) || []).filter((t) => t > cutoff);
    if (timestamps.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + windowMs - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({ error: message, retryAfterSec });
    }

    timestamps.push(now);
    hits.set(key, timestamps);
    return next();
  };
}
