import { Worker } from 'bullmq';
import { subDays } from 'date-fns';
import { createRedisConnection } from '@/lib/redis';
import { prisma } from '@/lib/prisma';
import { deleteS3Object } from '@/lib/s3';
import { logger } from '@/lib/logger';

/**
 * Cleanup worker — runs daily via cron at 2AM UTC (§6).
 * Permanently deletes:
 * 1. Documents soft-deleted more than 30 days ago (and their S3 objects)
 * 2. Folders soft-deleted more than 30 days ago
 * 3. Orphaned S3 keys (keys not referenced in any DocumentVersion)
 */
export function createCleanupWorker() {
  return new Worker(
    'cleanup',
    async (job) => {
      logger.info('Running daily cleanup job');
      const cutoff = subDays(new Date(), 30);

      // ─── 1. Purge deleted documents ──────────────────────────────────────
      const deletedDocs = await prisma.document.findMany({
        where: {
          deletedAt: { not: null, lt: cutoff },
        },
        include: {
          versions: { select: { s3Key: true } },
        },
      });

      logger.info({ count: deletedDocs.length }, 'Documents to permanently delete');

      for (const doc of deletedDocs) {
        // Delete all S3 objects for all versions
        for (const version of doc.versions) {
          try {
            await deleteS3Object(version.s3Key);
            logger.debug({ s3Key: version.s3Key }, 'Deleted S3 object');
          } catch (err) {
            logger.warn({ err, s3Key: version.s3Key }, 'Failed to delete S3 object');
          }
        }

        // Hard delete from database (cascade to DocumentVersion)
        await prisma.document.delete({ where: { id: doc.id } });
        logger.debug({ docId: doc.id }, 'Permanently deleted document');
      }

      // ─── 2. Purge deleted folders ────────────────────────────────────────
      const deletedFolders = await prisma.folder.findMany({
        where: {
          deletedAt: { not: null, lt: cutoff },
          // Only delete leaf-level deleted folders (children may still exist)
          children: { none: {} },
        },
      });

      for (const folder of deletedFolders) {
        await prisma.folder.delete({ where: { id: folder.id } });
        logger.debug({ folderId: folder.id }, 'Permanently deleted folder');
      }

      // ─── 3. Find orphaned S3 keys ────────────────────────────────────────
      // This would require listing all S3 objects and cross-referencing with DB.
      // In production, use S3 inventory reports. For now, log a summary.
      const versionCount = await prisma.documentVersion.count();
      logger.info(
        { versionCount, deletedDocs: deletedDocs.length, deletedFolders: deletedFolders.length },
        'Cleanup job complete'
      );
    },
    {
      connection: createRedisConnection(),
      concurrency: 1, // Single instance to avoid conflicts
    }
  );
}
