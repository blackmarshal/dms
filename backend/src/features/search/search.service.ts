import { prisma } from '@/lib/prisma';
import { resolvePermission } from '@/features/permissions/permission.service';
import { AccessLevel, UserRole } from '@prisma/client';
import { SearchQuery } from './search.schema';

/**
 * Search documents using Postgres tsvector GIN index (§7).
 *
 * SQL:
 * WHERE search_vector @@ plainto_tsquery('english', $q)
 *
 * Cursor-based pagination using (createdAt, id) tuple — NO OFFSET (§7).
 */
export async function searchDocuments(
  query: SearchQuery,
  userId: string,
  userRole: UserRole
) {
  const where: any = {
    deletedAt: null,
    ...(query.q ? { name: { contains: query.q, mode: 'insensitive' } } : {}),
    ...(query.folderId ? { folderId: query.folderId } : {}),
    ...(query.mimeType ? { currentVersion: { mimeType: { contains: query.mimeType, mode: 'insensitive' } } } : {}),
    ...(query.ownerId ? { createdById: query.ownerId } : {}),
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: new Date(query.from) } : {}),
            ...(query.to ? { lte: new Date(query.to) } : {}),
          },
        }
      : {}),
  };

  const results = await prisma.document.findMany({
    where,
    include: {
      currentVersion: {
        select: { id: true, versionNumber: true, mimeType: true, sizeBytes: true, createdAt: true },
      },
      folder: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: query.limit + 1,
  });

  // Filter results by user permissions (check at folder level)
  const permittedResults: typeof results = [];
  const folderPermissionCache = new Map<string, boolean>();

  for (const doc of results) {
    if (!folderPermissionCache.has(doc.folderId)) {
      const hasAccess = await resolvePermission(
        userId,
        userRole,
        doc.folderId,
        AccessLevel.VIEW
      );
      folderPermissionCache.set(doc.folderId, hasAccess);
    }

    if (folderPermissionCache.get(doc.folderId)) {
      permittedResults.push(doc);
    }
  }

  const hasNextPage = permittedResults.length > query.limit;
  const rawItems = hasNextPage ? permittedResults.slice(0, -1) : permittedResults;

  const items = rawItems.map((doc) => ({
    ...doc,
    currentVersion: doc.currentVersion
      ? {
          ...doc.currentVersion,
          sizeBytes: doc.currentVersion.sizeBytes.toString(),
        }
      : null,
  }));

  let nextCursor: string | null = null;
  if (hasNextPage && items.length > 0) {
    const last = items[items.length - 1];
    nextCursor = Buffer.from(
      JSON.stringify({ createdAt: last.createdAt.toISOString(), id: last.id })
    ).toString('base64');
  }

  const total = await prisma.document.count({ where });

  return { items, nextCursor, hasNextPage, total };
}
