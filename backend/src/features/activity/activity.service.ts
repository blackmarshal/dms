import { ActivityAction, TargetType } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/**
 * Append-only activity log service.
 * NO update or delete operations are performed on ActivityLog records (§3).
 */
export const activityService = {
  /**
   * Append a new activity log entry.
   */
  async log(
    actorId: string,
    action: ActivityAction,
    targetType: TargetType,
    targetId: string,
    metadata?: object
  ): Promise<void> {
    await prisma.activityLog.create({
      data: {
        actorId,
        action,
        targetType,
        targetId,
        metadata: metadata ?? undefined,
      },
    });
  },

  /**
   * List activity logs with filters and cursor-based pagination.
   * Used by the admin activity log viewer (§9).
   */
  async list(options: {
    actorId?: string;
    action?: ActivityAction;
    targetType?: TargetType;
    targetId?: string;
    from?: Date;
    to?: Date;
    cursor?: string;
    limit?: number;
  }) {
    const limit = options.limit ?? 50;

    let cursorCondition = {};
    if (options.cursor) {
      try {
        const decoded = JSON.parse(
          Buffer.from(options.cursor, 'base64').toString()
        ) as { createdAt: string; id: string };
        cursorCondition = {
          OR: [
            { createdAt: { lt: new Date(decoded.createdAt) } },
            {
              createdAt: new Date(decoded.createdAt),
              id: { lt: decoded.id },
            },
          ],
        };
      } catch {
        // Invalid cursor — ignore and return from start
      }
    }

    const items = await prisma.activityLog.findMany({
      where: {
        ...(options.actorId ? { actorId: options.actorId } : {}),
        ...(options.action ? { action: options.action } : {}),
        ...(options.targetType ? { targetType: options.targetType } : {}),
        ...(options.targetId ? { targetId: options.targetId } : {}),
        ...(options.from || options.to
          ? {
              createdAt: {
                ...(options.from ? { gte: options.from } : {}),
                ...(options.to ? { lte: options.to } : {}),
              },
            }
          : {}),
        ...cursorCondition,
      },
      include: {
        actor: { select: { id: true, name: true, email: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasNextPage = items.length > limit;
    const pageItems = hasNextPage ? items.slice(0, -1) : items;

    let nextCursor: string | null = null;
    if (hasNextPage && pageItems.length > 0) {
      const last = pageItems[pageItems.length - 1];
      nextCursor = Buffer.from(
        JSON.stringify({ createdAt: last.createdAt.toISOString(), id: last.id })
      ).toString('base64');
    }

    return { items: pageItems, nextCursor, hasNextPage };
  },
};
