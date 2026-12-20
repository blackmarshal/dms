import Redis from 'ioredis';
import { env } from '@/config/env';
import { logger } from './logger';

// Singleton Redis client shared by BullMQ workers and rate limiter
export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: null, // Required by BullMQ
  enableReadyCheck: false,
});

redis.on('connect', () => logger.info('✅ Redis connected'));
redis.on('error', (err) => logger.error({ err }, 'Redis error'));

/**
 * Create a new Redis connection (BullMQ workers need separate connections)
 */
export function createRedisConnection(): Redis {
  return new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
}
