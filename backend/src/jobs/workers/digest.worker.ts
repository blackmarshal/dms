import { Worker } from 'bullmq';
import { subDays } from 'date-fns';
import { createRedisConnection } from '@/lib/redis';
import { prisma } from '@/lib/prisma';
import { emailQueue } from '../queues';
import { logger } from '@/lib/logger';

/**
 * Digest worker — runs weekly via cron on Monday 8AM UTC (§6).
 * Batches activity per-user into single digest emails to prevent spam.
 */
export function createDigestWorker() {
  return new Worker(
    'digest',
    async (job) => {
      logger.info('Running weekly digest job');
      const oneWeekAgo = subDays(new Date(), 7);

      // Get all active users
      const users = await prisma.user.findMany({
        where: { status: 'ACTIVE' },
        select: { id: true, email: true, name: true },
      });

      for (const user of users) {
        // Get this user's activity for the past week
        const activities = await prisma.activityLog.findMany({
          where: {
            actorId: user.id,
            createdAt: { gte: oneWeekAgo },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: { action: true, targetId: true, createdAt: true },
        });

        if (activities.length === 0) continue; // Skip users with no activity

        // Create EmailLog record
        const emailLog = await prisma.emailLog.create({
          data: {
            userId: user.id,
            type: 'digest',
            payload: { activityCount: activities.length },
            status: 'queued',
          },
        });

        // Enqueue send-digest job
        await emailQueue.add('send-digest', {
          to: user.email,
          userId: user.id,
          activities: activities.map((a) => ({
            action: a.action,
            targetId: a.targetId,
            createdAt: a.createdAt,
          })),
        });

        logger.debug({ userId: user.id, activityCount: activities.length }, 'Digest enqueued');
      }

      logger.info({ userCount: users.length }, 'Weekly digest job complete');
    },
    {
      connection: createRedisConnection(),
      concurrency: 1,
    }
  );
}
