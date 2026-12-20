import { Worker } from 'bullmq';
import sharp from 'sharp';
import { Readable } from 'stream';
import { createRedisConnection } from '@/lib/redis';
import { getS3ObjectStream } from '@/lib/s3';
import { s3Client, buildThumbnailKey } from '@/lib/s3';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { env } from '@/config/env';
import { logger } from '@/lib/logger';

/**
 * Thumbnail generation worker.
 * Best-effort: failure is non-blocking (§6).
 * Generates WebP thumbnails for image files.
 */
export function createThumbnailWorker() {
  return new Worker(
    'thumbnail',
    async (job) => {
      const { documentId, versionId, s3Key } = job.data as {
        documentId: string;
        versionId: string;
        s3Key: string;
      };

      logger.info({ documentId, s3Key }, 'Generating thumbnail');

      try {
        const stream = await getS3ObjectStream(s3Key);
        if (!stream) {
          logger.warn({ documentId }, 'Could not stream file for thumbnail');
          return; // Non-blocking — just return
        }

        // Convert stream to buffer
        const chunks: Buffer[] = [];
        const readable = stream as unknown as Readable;
        for await (const chunk of readable) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const buffer = Buffer.concat(chunks);

        // Generate 300x300 WebP thumbnail (crop to fit)
        const thumbnail = await sharp(buffer)
          .resize(300, 300, { fit: 'cover', position: 'centre' })
          .webp({ quality: 80 })
          .toBuffer();

        // Upload thumbnail to S3
        const thumbnailKey = buildThumbnailKey(documentId);
        await s3Client.send(
          new PutObjectCommand({
            Bucket: env.S3_BUCKET,
            Key: thumbnailKey,
            Body: thumbnail,
            ContentType: 'image/webp',
          })
        );

        logger.info({ documentId, thumbnailKey }, 'Thumbnail generated successfully');
      } catch (err) {
        // Best-effort — log but do not rethrow (failure is non-blocking)
        logger.warn({ err, documentId }, 'Thumbnail generation failed (non-blocking)');
      }
    },
    {
      connection: createRedisConnection(),
      concurrency: 3,
    }
  );
}
