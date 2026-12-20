import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { redis } from '@/lib/redis';
import { Request } from 'express';

/**
 * Create a Redis-backed rate limiter.
 * Uses IP + optional key combinator for auth endpoints.
 */
function createLimiter(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
  keyGenerator?: (req: Request) => string;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    max: options.max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator:
      options.keyGenerator ??
      ((req) => {
        // Default: use IP address
        return req.ip ?? 'unknown';
      }),
    store: new RedisStore({
      // @ts-expect-error — ioredis compatible
      sendCommand: (...args: string[]) => redis.call(...args),
      prefix: `rl:${options.keyPrefix}:`,
    }),
    handler: (req, res) => {
      res.status(429).json({
        error: 'Too many requests. Please try again later.',
        code: 'RATE_LIMITED',
        retryAfter: Math.ceil(options.windowMs / 1000),
      });
    },
  });
}

/**
 * Login rate limiter: 10 attempts per IP+email combo per 15 minutes (§4.3, §11).
 */
export const loginRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  keyPrefix: 'login',
  keyGenerator: (req) => {
    // Combine IP + email for targeted rate limiting
    const ip = req.ip ?? 'unknown';
    const email = (req.body?.email as string | undefined) ?? '';
    return `${ip}:${email.toLowerCase()}`;
  },
});

/**
 * Refresh token rate limiter: 20 attempts per IP per 15 minutes (§4.3).
 */
export const refreshRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyPrefix: 'refresh',
});

/**
 * Forgot password rate limiter: 5 attempts per IP per hour (§4.3).
 */
export const forgotPasswordRateLimiter = createLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  keyPrefix: 'forgot-password',
});
