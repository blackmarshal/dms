import { Request, Response, NextFunction } from 'express';
import {
  CreateFolderSchema,
  UpdateFolderSchema,
  AddPermissionSchema,
} from './folder.schema';
import {
  createFolder,
  getFolder,
  listChildren,
  updateFolder,
  softDeleteFolder,
  getFolderPermissions,
  addFolderPermission,
} from './folder.service';

export async function getFolderController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const folder = await getFolder(req.params.id);
    const children = await listChildren(req.params.id);
    res.json({ folder, children });
  } catch (err) {
    next(err);
  }
}

export async function createFolderController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = CreateFolderSchema.parse(req.body);
    const folder = await createFolder(body, req.user!.id);
    res.status(201).json(folder);
  } catch (err) {
    next(err);
  }
}

export async function updateFolderController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = UpdateFolderSchema.parse(req.body);
    const folder = await updateFolder(req.params.id, body, req.user!.id);
    res.json(folder);
  } catch (err) {
    next(err);
  }
}

export async function deleteFolderController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await softDeleteFolder(req.params.id, req.user!.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function getFolderPermissionsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const permissions = await getFolderPermissions(req.params.id);
    res.json(permissions);
  } catch (err) {
    next(err);
  }
}

export async function addFolderPermissionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = AddPermissionSchema.parse(req.body);
    const permission = await addFolderPermission(
      req.params.id,
      body,
      req.user!.id
    );
    res.status(201).json(permission);
  } catch (err) {
    next(err);
  }
}
