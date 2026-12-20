import { z } from 'zod';

export const SearchQuerySchema = z.object({
  q: z.string().optional(),
  folderId: z.string().min(1).optional(),
  mimeType: z.string().optional(),
  ownerId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type SearchQuery = z.infer<typeof SearchQuerySchema>;
