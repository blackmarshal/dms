import { Worker } from 'bullmq';
import { createRedisConnection } from '@/lib/redis';
import { prisma } from '@/lib/prisma';
import {
  sendInviteEmail,
  sendPasswordResetEmail,
  sendShareNotificationEmail,
  sendWeeklyDigestEmail,
} from '@/lib/mailer';
import { logger } from '@/lib/logger';

export function createEmailWorker() {
  return new Worker(
    'email',
    async (job) => {
      logger.info({ jobId: job.id, name: job.name }, 'Processing email job');

      switch (job.name) {
        case 'send-invite': {
          const { to, name, inviteToken, userId } = job.data as {
            to: string;
            name: string;
            inviteToken: string;
            userId: string;
          };
          await sendInviteEmail(to, name, inviteToken);
          // Update email log status
          await prisma.emailLog.updateMany({
            where: { userId, type: 'invite', status: 'queued' },
            data: { status: 'sent', sentAt: new Date() },
          });
          break;
        }

        case 'send-password-reset': {
          const { to, resetToken, userId } = job.data as {
            to: string;
            resetToken: string;
            userId: string;
          };
          await sendPasswordResetEmail(to, resetToken);
          await prisma.emailLog.updateMany({
            where: { userId, type: 'password_reset', status: 'queued' },
            data: { status: 'sent', sentAt: new Date() },
          });
          break;
        }

        case 'send-share-notification': {
          const { to, documentName, sharedByName, documentId, userId } =
            job.data as {
              to: string;
              documentName: string;
              sharedByName: string;
              documentId: string;
              userId: string;
            };
          await sendShareNotificationEmail(to, documentName, sharedByName, documentId);
          await prisma.emailLog.updateMany({
            where: { userId, type: 'share', status: 'queued' },
            data: { status: 'sent', sentAt: new Date() },
          });
          break;
        }

        case 'send-digest': {
          const { to, activities, userId } = job.data as {
            to: string;
            activities: Array<{ action: string; targetId: string; createdAt: Date }>;
            userId: string;
          };
          await sendWeeklyDigestEmail(to, activities);
          await prisma.emailLog.updateMany({
            where: { userId, type: 'digest', status: 'queued' },
            data: { status: 'sent', sentAt: new Date() },
          });
          break;
        }

        default:
          logger.warn({ jobName: job.name }, 'Unknown email job name');
      }
    },
    {
      connection: createRedisConnection(),
      concurrency: 5,
    }
  );
}
