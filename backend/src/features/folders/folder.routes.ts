import { Router } from 'express';
import { authenticate } from '@/middleware/auth';
import { requireFolderAccess } from '@/features/permissions/permission.middleware';
import { AccessLevel } from '@prisma/client';
import {
  getFolderController,
  createFolderController,
  updateFolderController,
  deleteFolderController,
  getFolderPermissionsController,
  addFolderPermissionController,
} from './folder.controller';
import { listDocumentsController } from '@/features/documents/document.controller';

export const folderRouter = Router();

folderRouter.use(authenticate);

// GET /folders/:id — View folder + children
folderRouter.get(
  '/:id',
  requireFolderAccess(AccessLevel.VIEW),
  getFolderController
);

// GET /folders/:id/documents — List documents in folder (§8)
folderRouter.get(
  '/:id/documents',
  requireFolderAccess(AccessLevel.VIEW),
  listDocumentsController
);

// POST /folders — Create folder (EDIT on parent if specified)
folderRouter.post('/', createFolderController);

// PATCH /folders/:id — Rename or move folder
folderRouter.patch(
  '/:id',
  requireFolderAccess(AccessLevel.MANAGE),
  updateFolderController
);

// DELETE /folders/:id — Soft delete
folderRouter.delete(
  '/:id',
  requireFolderAccess(AccessLevel.MANAGE),
  deleteFolderController
);

// GET /folders/:id/permissions — List direct permissions
folderRouter.get(
  '/:id/permissions',
  requireFolderAccess(AccessLevel.MANAGE),
  getFolderPermissionsController
);

// POST /folders/:id/permissions — Grant permission
folderRouter.post(
  '/:id/permissions',
  requireFolderAccess(AccessLevel.MANAGE),
  addFolderPermissionController
);
