import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { addDays } from 'date-fns';
import { prisma } from '@/lib/prisma';
import { AppError } from '@/middleware/errorHandler';
import { emailQueue } from '@/jobs/queues';
import { getAllQueueCounts } from '@/jobs/queues';
import { activityService } from '@/features/activity/activity.service';
import { env } from '@/config/env';
import { UserStatus } from '@prisma/client';
import { InviteUserInput, UpdateUserInput, ActivityFilterInput } from './admin.schema';

// ─── User Management ─────────────────────────────────────────────────────────

export async function listUsers() {
  return prisma.user.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: { uploadedVersions: true, ownedFolders: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

/**
 * Invite a new user (§9).
 * Creates user with INVITED status. Does NOT hard-delete users.
 */
export async function inviteUser(input: InviteUserInput, invitedBy: string) {
  // Check if email already exists
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new AppError(409, 'User with this email already exists', 'CONFLICT');

  // Generate invite token
  const rawToken = randomBytes(32).toString('hex');
  const tokenHash = await bcrypt.hash(rawToken, env.BCRYPT_COST);
  const expiresAt = addDays(new Date(), 2); // 48 hour invite expiry

  const user = await prisma.$transaction(async (tx) => {
    // Create user in INVITED state (§9 — no hard-delete users)
    const newUser = await tx.user.create({
      data: {
        email: input.email,
        name: input.name,
        role: input.role,
        status: UserStatus.INVITED,
        passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), 4), // Placeholder hash
      },
    });

    // Store invite token in EmailLog
    await tx.emailLog.create({
      data: {
        userId: newUser.id,
        type: 'invite',
        payload: {
          inviteToken: tokenHash,
          expiresAt: expiresAt.toISOString(),
          used: false,
        },
        status: 'queued',
      },
    });

    return newUser;
  });

  // Enqueue invite email
  await emailQueue.add('send-invite', {
    to: user.email,
    name: user.name,
    inviteToken: rawToken,
    userId: user.id,
  });

  await activityService.log(invitedBy, 'PERMISSION_CHANGE', 'USER', user.id, {
    action: 'invite',
    email: input.email,
    role: input.role,
  });

  return { id: user.id, email: user.email, name: user.name, role: user.role, status: user.status };
}

export async function updateUser(id: string, input: UpdateUserInput, actorId: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new AppError(404, 'User not found', 'NOT_FOUND');

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(input.role ? { role: input.role } : {}),
      ...(input.name ? { name: input.name } : {}),
    },
    select: { id: true, email: true, name: true, role: true, status: true },
  });

  await activityService.log(actorId, 'PERMISSION_CHANGE', 'USER', id, {
    changes: input,
  });

  return updated;
}

/**
 * Disable a user (§9). Soft operation — does NOT hard-delete.
 * Also revokes all their refresh tokens.
 */
export async function disableUser(id: string, actorId: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new AppError(404, 'User not found', 'NOT_FOUND');
  if (user.id === actorId) throw new AppError(400, 'Cannot disable yourself', 'SELF_DISABLE');

  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { status: UserStatus.DISABLED },
    }),
    // Revoke all refresh tokens → forces immediate logout everywhere
    prisma.refreshToken.updateMany({
      where: { userId: id, revoked: false },
      data: { revoked: true },
    }),
  ]);

  await activityService.log(actorId, 'PERMISSION_CHANGE', 'USER', id, {
    action: 'disable',
  });

  return { message: `User ${user.email} disabled and all sessions revoked` };
}

// ─── Storage Usage (§9) ──────────────────────────────────────────────────────

export async function getStorageUsage() {
  // Per-user storage: sum of sizeBytes of all their uploaded versions
  const perUser = await prisma.documentVersion.groupBy({
    by: ['uploadedById'],
    _sum: { sizeBytes: true },
    _count: { id: true },
  });

  const userIds = perUser.map((r) => r.uploadedById);
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true, email: true },
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  const perUserResult = perUser.map((r) => ({
    user: userMap.get(r.uploadedById),
    totalBytes: Number(r._sum.sizeBytes ?? 0),
    fileCount: r._count.id,
  }));

  // Per-folder storage: sum of sizeBytes of current versions of documents in each folder
  const perFolder = await prisma.document.findMany({
    where: { deletedAt: null, currentVersion: { isNot: null } },
    include: {
      currentVersion: { select: { sizeBytes: true } },
      folder: { select: { id: true, name: true, path: true } },
    },
  });

  const folderMap = new Map<string, { name: string; path: string; totalBytes: number; fileCount: number }>();
  for (const doc of perFolder) {
    if (!doc.currentVersion) continue;
    const key = doc.folderId;
    const existing = folderMap.get(key) ?? {
      name: doc.folder.name,
      path: doc.folder.path,
      totalBytes: 0,
      fileCount: 0,
    };
    folderMap.set(key, {
      ...existing,
      totalBytes: existing.totalBytes + Number(doc.currentVersion.sizeBytes),
      fileCount: existing.fileCount + 1,
    });
  }

  const totalBytes = perUserResult.reduce((sum, r) => sum + r.totalBytes, 0);

  return {
    totalBytes,
    perUser: perUserResult,
    perFolder: Array.from(folderMap.entries()).map(([id, data]) => ({ id, ...data })),
    generatedAt: new Date().toISOString(),
  };
}

// ─── Document Overview (§9) ──────────────────────────────────────────────────

export async function getDocumentOverview() {
  const [recent, quarantined, failed] = await Promise.all([
    // Recently uploaded available files
    prisma.document.findMany({
      where: { status: 'AVAILABLE', deletedAt: null },
      include: {
        currentVersion: { select: { mimeType: true, sizeBytes: true } },
        folder: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    // Quarantined files needing attention
    prisma.document.findMany({
      where: { status: 'QUARANTINED', deletedAt: null },
      include: {
        folder: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    // Failed uploads
    prisma.document.findMany({
      where: { status: 'FAILED', deletedAt: null },
      include: {
        folder: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const serializedRecent = recent.map((doc) => ({
    ...doc,
    currentVersion: doc.currentVersion
      ? {
          ...doc.currentVersion,
          sizeBytes: doc.currentVersion.sizeBytes.toString(),
        }
      : null,
  }));

  return { recentlyUploaded: serializedRecent, quarantined, failed };
}

// ─── Activity Log (§9) ──────────────────────────────────────────────────────

export async function getActivityLog(filters: ActivityFilterInput) {
  return activityService.list({
    actorId: filters.actorId,
    action: filters.action,
    targetType: filters.targetType,
    targetId: filters.targetId,
    from: filters.from ? new Date(filters.from) : undefined,
    to: filters.to ? new Date(filters.to) : undefined,
    cursor: filters.cursor,
    limit: filters.limit,
  });
}

// ─── Queue Health (§9) ──────────────────────────────────────────────────────

export async function getQueueHealth() {
  return getAllQueueCounts();
}
