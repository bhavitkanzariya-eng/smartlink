import type { NextFunction, Request, Response } from "express";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export function createInMemoryRateLimiter(options: {
  windowSeconds: number;
  maxAttempts: number;
  keyGenerator?: (request: Request) => string;
}) {
  const windowMs = Math.max(1, options.windowSeconds) * 1000;
  const maxAttempts = Math.max(1, options.maxAttempts);
  const entries = new Map<string, RateLimitEntry>();
  const keyGenerator =
    options.keyGenerator ??
    ((request: Request) => `${request.path}:${request.ip ?? "unknown"}`);

  function cleanupExpiredEntries(now: number) {
    if (entries.size < 2000) {
      return;
    }

    for (const [key, entry] of entries.entries()) {
      if (entry.resetAt <= now) {
        entries.delete(key);
      }
    }
  }

  return (request: Request, response: Response, next: NextFunction) => {
    const now = Date.now();
    cleanupExpiredEntries(now);

    const key = keyGenerator(request);
    const current = entries.get(key);

    if (!current || current.resetAt <= now) {
      const resetAt = now + windowMs;
      entries.set(key, {
        count: 1,
        resetAt
      });

      response.setHeader("X-RateLimit-Limit", String(maxAttempts));
      response.setHeader("X-RateLimit-Remaining", String(maxAttempts - 1));
      response.setHeader("X-RateLimit-Reset", String(Math.ceil(resetAt / 1000)));
      next();
      return;
    }

    if (current.count >= maxAttempts) {
      const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));

      response.setHeader("Retry-After", String(retryAfterSeconds));
      response.setHeader("X-RateLimit-Limit", String(maxAttempts));
      response.setHeader("X-RateLimit-Remaining", "0");
      response.setHeader("X-RateLimit-Reset", String(Math.ceil(current.resetAt / 1000)));
      response.status(429).json({
        code: "rate_limited",
        message: "Too many requests. Please retry later."
      });
      return;
    }

    current.count += 1;
    entries.set(key, current);

    response.setHeader("X-RateLimit-Limit", String(maxAttempts));
    response.setHeader("X-RateLimit-Remaining", String(Math.max(0, maxAttempts - current.count)));
    response.setHeader("X-RateLimit-Reset", String(Math.ceil(current.resetAt / 1000)));
    next();
  };
}
