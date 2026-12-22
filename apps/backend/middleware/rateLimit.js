/**
 * Tiny in-memory fixed-window rate limiter. No external dependency.
 *
 * Good enough for a single Node process guarding low-value public endpoints
 * (client error ingestion). For auth/payment endpoints across multiple
 * processes, replace with express-rate-limit + a shared store before scaling
 * horizontally.
 */
export function rateLimit({ windowMs = 60_000, max = 60, keyFn } = {}) {
  const hits = new Map(); // key -> { count, resetAt }

  // opportunistic sweep so the map can't grow forever
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, windowMs).unref?.();

  return function rateLimitMw(req, res, next) {
    const key = keyFn ? keyFn(req) : req.ip;
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({ error: "Too many requests." });
    }
    next();
  };
}
