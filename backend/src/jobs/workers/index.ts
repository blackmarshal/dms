import { Worker } from 'bullmq';
import { createEmailWorker } from './email.worker';
import { createVirusScanWorker } from './virus-scan.worker';
import { createThumbnailWorker } from './thumbnail.worker';
import { createCleanupWorker } from './cleanup.worker';
import { createDigestWorker } from './digest.worker';
import { logger } from '@/lib/logger';

let workers: Worker[] = [];

export async function startWorkers(): Promise<void> {
  workers = [
    createEmailWorker(),
    createVirusScanWorker(),
    createThumbnailWorker(),
    createCleanupWorker(),
    createDigestWorker(),
  ];

  for (const worker of workers) {
    worker.on('completed', (job) => {
      logger.debug({ jobId: job.id, queue: worker.name }, 'Job completed');
    });
    worker.on('failed', (job, err) => {
      logger.error({ jobId: job?.id, queue: worker.name, err }, 'Job failed');
    });
  }

  logger.info(`✅ ${workers.length} BullMQ workers started`);
}

export async function stopWorkers(): Promise<void> {
  await Promise.all(workers.map((w) => w.close()));
  logger.info('All workers stopped');
}
