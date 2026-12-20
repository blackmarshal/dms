import { Request, Response, NextFunction } from 'express';
import { AccessLevel } from '@prisma/client';
import { resolvePermission } from './permission.service';
import { AppError } from '@/middleware/errorHandler';

/**
 * Middleware factory: Require a minimum access level for a folder.
 *
 * Reads the folderId from:
 * 1. req.params.id (most folder routes)
 * 2. req.params.folderId
 * 3. req.body.folderId (document creation)
 *
 * @example router.post('/folders', authenticate, requireFolderAccess(AccessLevel.EDIT), handler)
 */
export function requireFolderAccess(requiredLevel: AccessLevel) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
      return;
    }

    const folderId =
      req.params.id ??
      req.params.folderId ??
      (req.body as { folderId?: string })?.folderId;

    if (!folderId) {
      next(new AppError(400, 'Folder ID is required', 'MISSING_FOLDER_ID'));
      return;
    }

    const hasAccess = await resolvePermission(
      req.user.id,
      req.user.role,
      folderId,
      requiredLevel
    );

    if (!hasAccess) {
      next(
        new AppError(
          403,
          `You do not have ${requiredLevel} access to this folder`,
          'INSUFFICIENT_PERMISSION'
        )
      );
      return;
    }

    next();
  };
}
