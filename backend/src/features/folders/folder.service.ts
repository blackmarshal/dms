import { prisma } from '@/lib/prisma';
import { AppError } from '@/middleware/errorHandler';
import {
  CreateFolderInput,
  UpdateFolderInput,
  AddPermissionInput,
} from './folder.schema';
import { activityService } from '@/features/activity/activity.service';

// ─── Create Folder ────────────────────────────────────────────────────────────

export async function createFolder(
  input: CreateFolderInput,
  ownerId: string
): Promise<object> {
  let path: string;
  let parentId = input.parentId ?? null;

  if (parentId) {
    const parent = await prisma.folder.findUnique({
      where: { id: parentId, deletedAt: null },
    });
    if (!parent) throw new AppError(404, 'Parent folder not found', 'NOT_FOUND');
    // Path is built after we know the new folder's ID
    const tempId = crypto.randomUUID();
    path = `${parent.path}${tempId}/`;
    // Create with temp — we'll fix below
    const folder = await prisma.folder.create({
      data: {
        id: tempId,
        name: input.name,
        parentId,
        path,
        ownerId,
      },
    });
    return folder;
  } else {
    // Root-level folder
    const tempId = crypto.randomUUID();
    path = `/${tempId}/`;
    const folder = await prisma.folder.create({
      data: {
        id: tempId,
        name: input.name,
        parentId: null,
        path,
        ownerId,
      },
    });
    return folder;
  }
}

// ─── Get Folder with Breadcrumbs ────────────────────────────────────────────

export async function getFolder(id: string) {
  if (id === 'root') {
    const [rootChildrenCount, rootDocumentsCount] = await Promise.all([
      prisma.folder.count({
        where: { parentId: null, deletedAt: null },
      }),
      prisma.document.count({
        where: { folderId: 'root', deletedAt: null },
      }),
    ]);
    return {
      id: 'root',
      name: 'My Drive',
      parentId: null,
      path: '/',
      ownerId: 'system',
      createdAt: new Date().toISOString(),
      deletedAt: null,
      breadcrumbs: [],
      _count: { children: rootChildrenCount, documents: rootDocumentsCount },
    };
  }

  const folder = await prisma.folder.findUnique({
    where: { id, deletedAt: null },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      permissions: {
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
      },
      _count: {
        select: {
          children: { where: { deletedAt: null } },
          documents: { where: { deletedAt: null } },
        },
      },
    },
  });

  if (!folder) throw new AppError(404, 'Folder not found', 'NOT_FOUND');

  const breadcrumbs = await generateBreadcrumbs(folder.path);

  return { ...folder, breadcrumbs };
}

/**
 * Generate breadcrumbs from the materialized path string (§4.1).
 * Path format: "/rootId/childId/grandchildId/"
 */
async function generateBreadcrumbs(
  path: string
): Promise<Array<{ id: string; name: string }>> {
  // Extract folder IDs from path
  const ids = path.split('/').filter(Boolean);
  if (ids.length === 0) return [];

  const folders = await prisma.folder.findMany({
    where: { id: { in: ids }, deletedAt: null },
    select: { id: true, name: true },
  });

  // Return in path order
  const map = new Map(folders.map((f) => [f.id, f.name]));
  return ids
    .filter((id) => map.has(id))
    .map((id) => ({ id, name: map.get(id)! }));
}

// ─── List Children ───────────────────────────────────────────────────────────

export async function listChildren(parentId: string) {
  const targetParentId = parentId === 'root' ? null : parentId;
  return prisma.folder.findMany({
    where: { parentId: targetParentId, deletedAt: null },
    include: {
      owner: { select: { id: true, name: true } },
      _count: {
        select: {
          children: { where: { deletedAt: null } },
          documents: { where: { deletedAt: null } },
        },
      },
    },
    orderBy: { name: 'asc' },
  });
}

// ─── Update Folder (Rename / Move) ──────────────────────────────────────────

export async function updateFolder(
  id: string,
  input: UpdateFolderInput,
  userId: string
): Promise<object> {
  const folder = await prisma.folder.findUnique({
    where: { id, deletedAt: null },
  });
  if (!folder) throw new AppError(404, 'Folder not found', 'NOT_FOUND');

  // Handle move (parentId change) with subtree path update
  if (input.parentId !== undefined && input.parentId !== folder.parentId) {
    return moveFolder(id, input.parentId, input.name ?? folder.name, userId);
  }

  // Simple rename
  const updated = await prisma.folder.update({
    where: { id },
    data: { name: input.name ?? folder.name },
  });

  await activityService.log(userId, 'RENAME', 'FOLDER', id, {
    oldName: folder.name,
    newName: updated.name,
  });

  return updated;
}

/**
 * Move a folder subtree using raw SQL for efficient bulk path update (§4.1).
 * This updates the path of the moved folder AND all its descendants in one query.
 *
 * SQL per spec §4.1:
 * UPDATE "Folder"
 * SET path = $newPrefix || substring(path from length($oldPrefix) + 1)
 * WHERE path LIKE $oldPrefix || '%';
 */
async function moveFolder(
  folderId: string,
  newParentId: string | null,
  name: string,
  userId: string
): Promise<object> {
  const folder = await prisma.folder.findUnique({
    where: { id: folderId, deletedAt: null },
  });
  if (!folder) throw new AppError(404, 'Folder not found', 'NOT_FOUND');

  // Prevent moving a folder into its own subtree
  if (newParentId) {
    const targetParent = await prisma.folder.findUnique({
      where: { id: newParentId, deletedAt: null },
    });
    if (!targetParent)
      throw new AppError(404, 'Target parent folder not found', 'NOT_FOUND');
    if (targetParent.path.startsWith(folder.path)) {
      throw new AppError(
        400,
        'Cannot move a folder into its own subtree',
        'CIRCULAR_REFERENCE'
      );
    }
    const newPath = `${targetParent.path}${folderId}/`;
    const oldPath = folder.path;

    await prisma.$transaction(async (tx) => {
      // Bulk update all descendant paths using raw SQL (§4.1)
      await tx.$executeRaw`
        UPDATE "Folder"
        SET path = ${newPath} || substring(path from ${oldPath.length + 1})
        WHERE path LIKE ${oldPath + '%'}
          AND id != ${folderId}
      `;

      // Update the moved folder itself
      await tx.folder.update({
        where: { id: folderId },
        data: { parentId: newParentId, path: newPath, name },
      });
    });

    await activityService.log(userId, 'MOVE', 'FOLDER', folderId, {
      fromParentId: folder.parentId,
      toParentId: newParentId,
    });

    return prisma.folder.findUnique({ where: { id: folderId } }) as Promise<object>;
  }

  // Move to root
  const newPath = `/${folderId}/`;
  const oldPath = folder.path;

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      UPDATE "Folder"
      SET path = ${newPath} || substring(path from ${oldPath.length + 1})
      WHERE path LIKE ${oldPath + '%'}
        AND id != ${folderId}
    `;
    await tx.folder.update({
      where: { id: folderId },
      data: { parentId: null, path: newPath, name },
    });
  });

  return prisma.folder.findUnique({ where: { id: folderId } }) as Promise<object>;
}

// ─── Soft Delete ─────────────────────────────────────────────────────────────

export async function softDeleteFolder(
  id: string,
  userId: string
): Promise<void> {
  const folder = await prisma.folder.findUnique({
    where: { id, deletedAt: null },
  });
  if (!folder) throw new AppError(404, 'Folder not found', 'NOT_FOUND');

  const now = new Date();

  await prisma.$transaction(async (tx) => {
    // Soft delete the folder and all descendants (path LIKE pattern)
    await tx.$executeRaw`
      UPDATE "Folder" SET "deletedAt" = ${now}
      WHERE path LIKE ${folder.path + '%'} AND "deletedAt" IS NULL
    `;

    // Soft delete all documents in those folders
    await tx.$executeRaw`
      UPDATE "Document" SET "deletedAt" = ${now}
      WHERE "folderId" IN (
        SELECT id FROM "Folder" WHERE path LIKE ${folder.path + '%'}
      ) AND "deletedAt" IS NULL
    `;
  });

  await activityService.log(userId, 'DELETE', 'FOLDER', id);
}

// ─── Folder Permissions ───────────────────────────────────────────────────────

export async function getFolderPermissions(folderId: string) {
  const folder = await prisma.folder.findUnique({
    where: { id: folderId, deletedAt: null },
  });
  if (!folder) throw new AppError(404, 'Folder not found', 'NOT_FOUND');

  return prisma.folderPermission.findMany({
    where: { folderId },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function addFolderPermission(
  folderId: string,
  input: AddPermissionInput,
  actorId: string
): Promise<object> {
  const folder = await prisma.folder.findUnique({
    where: { id: folderId, deletedAt: null },
  });
  if (!folder) throw new AppError(404, 'Folder not found', 'NOT_FOUND');

  // Enforce uniqueness in service layer (§3 schema note — NULL userId makes DB constraint unreliable)
  const existing = await prisma.folderPermission.findFirst({
    where: {
      folderId,
      userId: input.userId ?? null,
      role: input.role ?? null,
    },
  });

  if (existing) {
    // Update existing permission
    return prisma.folderPermission.update({
      where: { id: existing.id },
      data: { level: input.level },
    });
  }

  const permission = await prisma.folderPermission.create({
    data: {
      folderId,
      userId: input.userId ?? null,
      role: input.role ?? null,
      level: input.level,
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });

  await activityService.log(actorId, 'PERMISSION_CHANGE', 'FOLDER', folderId, {
    userId: input.userId,
    role: input.role,
    level: input.level,
  });

  return permission;
}
