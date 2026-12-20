import { z } from 'zod';
import { UserRole, ActivityAction, TargetType } from '@prisma/client';

export const InviteUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2),
  role: z.nativeEnum(UserRole).default(UserRole.EMPLOYEE),
});

export const UpdateUserSchema = z.object({
  role: z.nativeEnum(UserRole).optional(),
  name: z.string().min(2).optional(),
});

export const ActivityFilterSchema = z.object({
  actorId: z.string().uuid().optional(),
  action: z.nativeEnum(ActivityAction).optional(),
  targetType: z.nativeEnum(TargetType).optional(),
  targetId: z.string().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export type InviteUserInput = z.infer<typeof InviteUserSchema>;
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;
export type ActivityFilterInput = z.infer<typeof ActivityFilterSchema>;
