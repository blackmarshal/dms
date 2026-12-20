import { AccessLevel, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';

// ─── Access Level Hierarchy ──────────────────────────────────────────────────
// VIEW < EDIT < MANAGE
const ACCESS_LEVEL_RANK: Record<AccessLevel, number> = {
  VIEW: 1,
  EDIT: 2,
  MANAGE: 3,
};

function meetsLevel(granted: AccessLevel, required: AccessLevel): boolean {
  return ACCESS_LEVEL_RANK[granted] >= ACCESS_LEVEL_RANK[required];
}

// ─── Permission Resolution (§4.2 — exact 5-step algorithm) ──────────────────

/**
 * Resolves whether a user has the required access level for a folder.
 *
 * Resolution order (§4.2):
 * 1. ADMIN → always allow
 * 2. Direct user permission on the target folder
 * 3. Role-based permission on the target folder
 * 4. Walk up the parentId chain — first matching ancestor wins (closest wins)
 * 5. No match → deny
 */
export async function resolvePermission(
  userId: string,
  userRole: UserRole,
  folderId: string,
  requiredLevel: AccessLevel
): Promise<boolean> {
  // Root folder is accessible to all authenticated users for VIEW and EDIT (creating root folders)
  if (folderId === 'root') return true;

  // Step 1: ADMIN always has access
  if (userRole === UserRole.ADMIN) return true;

  return checkFolderPermission(userId, userRole, folderId, requiredLevel, new Set());
}

async function checkFolderPermission(
  userId: string,
  userRole: UserRole,
  folderId: string,
  requiredLevel: AccessLevel,
  visited: Set<string>
): Promise<boolean> {
  // Prevent infinite loops in malformed trees
  if (visited.has(folderId)) return false;
  visited.add(folderId);

  // Load the folder (need parentId for ancestor walk)
  const folder = await prisma.folder.findUnique({
    where: { id: folderId, deletedAt: null },
    select: { parentId: true, permissions: true },
  });

  if (!folder) return false;

  // Step 2: Direct user permission on this folder
  const userPermission = folder.permissions.find(
    (p) => p.userId === userId && p.userId !== null
  );
  if (userPermission) {
    return meetsLevel(userPermission.level, requiredLevel);
  }

  // Step 3: Role-based permission on this folder
  const rolePermission = folder.permissions.find(
    (p) => p.role === userRole && p.userId === null
  );
  if (rolePermission) {
    return meetsLevel(rolePermission.level, requiredLevel);
  }

  // Step 4: Walk up the parentId chain — closest ancestor wins
  if (folder.parentId) {
    return checkFolderPermission(
      userId,
      userRole,
      folder.parentId,
      requiredLevel,
      visited
    );
  }

  // Step 5: No match → deny
  return false;
}

/**
 * Get the effective access level of a user for a given folder.
 * Used in MANAGE operations where we need to know the level, not just yes/no.
 */
export async function getEffectiveAccessLevel(
  userId: string,
  userRole: UserRole,
  folderId: string
): Promise<AccessLevel | null> {
  if (userRole === UserRole.ADMIN) return AccessLevel.MANAGE;
  return findPermissionLevel(userId, userRole, folderId, new Set());
}

async function findPermissionLevel(
  userId: string,
  userRole: UserRole,
  folderId: string,
  visited: Set<string>
): Promise<AccessLevel | null> {
  if (visited.has(folderId)) return null;
  visited.add(folderId);

  const folder = await prisma.folder.findUnique({
    where: { id: folderId, deletedAt: null },
    select: { parentId: true, permissions: true },
  });

  if (!folder) return null;

  const userPermission = folder.permissions.find((p) => p.userId === userId);
  if (userPermission) return userPermission.level;

  const rolePermission = folder.permissions.find((p) => p.role === userRole && !p.userId);
  if (rolePermission) return rolePermission.level;

  if (folder.parentId) {
    return findPermissionLevel(userId, userRole, folder.parentId, visited);
  }

  return null;
}
