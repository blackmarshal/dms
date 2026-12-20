import { Worker } from 'bullmq';
import NodeClam from 'clamscan';
import { Readable } from 'stream';
import { createRedisConnection } from '@/lib/redis';
import { prisma } from '@/lib/prisma';
import { getS3ObjectStream } from '@/lib/s3';
import { thumbnailQueue } from '../queues';
import { env } from '@/config/env';
import { logger } from '@/lib/logger';
import { DocumentStatus } from '@prisma/client';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

// Initialize ClamAV scanner (connects to clamd daemon)
async function getClamAV() {
  const clamscan = await new NodeClam().init({
    clamdscan: {
      host: env.CLAMAV_HOST,
      port: env.CLAMAV_PORT,
      timeout: 60_000,
      localFallback: false,
    },
    preference: 'clamdscan',
  });
  return clamscan;
}

export function createVirusScanWorker() {
  return new Worker(
    'virus-scan',
    async (job) => {
      const { documentId, versionId, s3Key, isNewVersion } = job.data as {
        documentId: string;
        versionId: string;
        s3Key: string;
        isNewVersion: boolean;
      };

      logger.info({ documentId, s3Key }, 'Starting virus scan');

      let tmpFile: string | null = null;

      try {
        // Stream the file from S3 to a temp file for ClamAV scanning
        const stream = await getS3ObjectStream(s3Key);
        if (!stream) throw new Error('Failed to get S3 object stream');

        // Write to temp file
        tmpFile = path.join(os.tmpdir(), `scan-${documentId}-${Date.now()}`);
        await new Promise<void>((resolve, reject) => {
          const writeStream = fs.createWriteStream(tmpFile!);
          const readable = stream as unknown as Readable;
          readable.pipe(writeStream);
          writeStream.on('finish', resolve);
          writeStream.on('error', reject);
        });

        // Scan with ClamAV
        const clamscan = await getClamAV();
        const { isInfected, viruses } = await clamscan.scanFile(tmpFile);

        if (isInfected) {
          // ─── QUARANTINED ───────────────────────────────────────────────
          logger.warn({ documentId, viruses }, 'Virus detected — quarantining document');
          await prisma.document.update({
            where: { id: documentId },
            data: { status: DocumentStatus.QUARANTINED },
          });
        } else {
          // ─── AVAILABLE ─────────────────────────────────────────────────
          logger.info({ documentId }, 'Virus scan passed — document available');

          await prisma.$transaction(async (tx) => {
            await tx.document.update({
              where: { id: documentId },
              data: {
                status: DocumentStatus.AVAILABLE,
                // Only update currentVersionId after reaching AVAILABLE (§5.3)
                currentVersionId: versionId,
              },
            });
          });

          // Enqueue thumbnail generation (best-effort, §6)
          await thumbnailQueue.add('generate-thumbnail', {
            documentId,
            versionId,
            s3Key,
          });
        }
      } catch (err) {
        // Worker failure — mark document as FAILED (§6 table)
        logger.error({ err, documentId }, 'Virus scan worker failed');
        await prisma.document.update({
          where: { id: documentId },
          data: { status: DocumentStatus.FAILED },
        });
        throw err; // Re-throw for BullMQ retry
      } finally {
        // Cleanup temp file
        if (tmpFile && fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    },
    {
      connection: createRedisConnection(),
      concurrency: 2, // ClamAV is CPU-intensive
    }
  );
}
