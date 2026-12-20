import 'dotenv/config';
import http from 'http';
import { createApp } from './app';
import { env } from '@/config/env';
import { connectDatabase, disconnectDatabase } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { startWorkers, stopWorkers } from '@/jobs/workers';

import { initS3Storage } from '@/lib/s3';

async function main() {
  // Connect to database
  await connectDatabase();

  // Initialize S3 storage bucket and CORS rules
  await initS3Storage();

  // Start BullMQ workers
  await startWorkers();

  // Create HTTP server
  const app = createApp();
  const server = http.createServer(app);

  server.listen(env.PORT, () => {
    logger.info(
      `🚀 DMS API server running on http://localhost:${env.PORT} [${env.NODE_ENV}]`
    );
  });

  // ─── Graceful Shutdown ──────────────────────────────────────────────────
  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}. Graceful shutdown initiated...`);

    server.close(async () => {
      logger.info('HTTP server closed');

      await stopWorkers();
      await disconnectDatabase();

      logger.info('✅ Graceful shutdown complete');
      process.exit(0);
    });

    // Force exit after 30 seconds
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 30_000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled promise rejection');
  });

  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught exception — shutting down');
    process.exit(1);
  });
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start server');
  process.exit(1);
});
