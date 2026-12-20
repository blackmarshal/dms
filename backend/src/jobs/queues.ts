import { Queue } from 'bullmq';
import { createRedisConnection } from '@/lib/redis';

// ─── Connection ───────────────────────────────────────────────────────────────
// Each queue needs its own connection per BullMQ docs
const connection = createRedisConnection();

// ─── Queue Definitions (§6) ──────────────────────────────────────────────────

/**
 * Email queue — handles all transactional emails.
 * Jobs: send-invite, send-password-reset, send-share-notification, send-digest
 * Retry: 3x with exponential backoff
 */
export const emailQueue = new Queue('email', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000, // 5s, 10s, 20s
    },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
  },
});

/**
 * Virus scan queue — scans uploaded files with ClamAV.
 * Jobs: scan-file
 * Triggered after complete-upload or multipart-complete
 */
export const virusScanQueue = new Queue('virus-scan', {
  connection: createRedisConnection(),
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'fixed', delay: 10_000 },
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 200 },
  },
});

/**
 * Thumbnail generation queue — best-effort, failure is non-blocking (§6).
 * Jobs: generate-thumbnail
 * Triggered after virus scan clears
 */
export const thumbnailQueue = new Queue('thumbnail', {
  connection: createRedisConnection(),
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'fixed', delay: 5000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 100 },
  },
});

/**
 * Cleanup queue — purges soft-deleted items and orphaned S3 objects.
 * Jobs: purge-deleted-items
 * Cron: daily at 2AM UTC
 */
export const cleanupQueue = new Queue('cleanup', {
  connection: createRedisConnection(),
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: { count: 10 },
    removeOnFail: { count: 50 },
  },
});

/**
 * Digest queue — sends weekly activity digest emails to prevent spam (§6).
 * Jobs: send-weekly-digest
 * Cron: weekly, Monday 8AM UTC
 */
export const digestQueue = new Queue('digest', {
  connection: createRedisConnection(),
  defaultJobOptions: {
    attempts: 2,
    removeOnComplete: { count: 10 },
    removeOnFail: { count: 50 },
  },
});

// ─── Cron Jobs ────────────────────────────────────────────────────────────────

// Schedule cleanup to run daily at 2AM UTC
cleanupQueue.add(
  'purge-deleted-items',
  {},
  {
    repeat: { pattern: '0 2 * * *' }, // Cron: 2AM daily
    jobId: 'daily-cleanup', // Deduplicate
  }
);

// Schedule weekly digest every Monday at 8AM UTC
digestQueue.add(
  'send-weekly-digest',
  {},
  {
    repeat: { pattern: '0 8 * * 1' }, // Cron: Monday 8AM
    jobId: 'weekly-digest',
  }
);

// ─── Queue Health Helper (§9) ─────────────────────────────────────────────────

export async function getAllQueueCounts() {
  const queues = [
    { name: 'email', queue: emailQueue },
    { name: 'virus-scan', queue: virusScanQueue },
    { name: 'thumbnail', queue: thumbnailQueue },
    { name: 'cleanup', queue: cleanupQueue },
    { name: 'digest', queue: digestQueue },
  ];

  const counts = await Promise.all(
    queues.map(async ({ name, queue }) => ({
      name,
      ...(await queue.getJobCounts(
        'waiting',
        'active',
        'completed',
        'failed',
        'delayed'
      )),
    }))
  );

  return counts;
}
