import { z } from 'zod';
import { AccessLevel, UserRole } from '@prisma/client';

export const CreateFolderSchema = z.object({
  name: z.string().min(1).max(255),
  parentId: z.string().min(1).optional(),
});

export const UpdateFolderSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  parentId: z.string().min(1).nullable().optional(),
});

export const AddPermissionSchema = z.object({
  userId: z.string().uuid().optional(),
  role: z.nativeEnum(UserRole).optional(),
  level: z.nativeEnum(AccessLevel),
}).refine(
  (data) => data.userId != null || data.role != null,
  { message: 'Either userId or role must be provided' }
).refine(
  (data) => !(data.userId != null && data.role != null),
  { message: 'Provide either userId or role, not both' }
);

export type CreateFolderInput = z.infer<typeof CreateFolderSchema>;
export type UpdateFolderInput = z.infer<typeof UpdateFolderSchema>;
export type AddPermissionInput = z.infer<typeof AddPermissionSchema>;
