import { z } from 'zod';

export const CreateDocumentSchema = z.object({
  folderId: z.string().min(1),
  name: z.string().min(1).max(500),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive().max(100 * 1024 * 1024, 'File size cannot exceed 100 MB'),
  changeNote: z.string().optional(),
});

export const UploadNewVersionSchema = z.object({
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive().max(100 * 1024 * 1024, 'File size cannot exceed 100 MB'),
  changeNote: z.string().optional(),
});

export const CompleteUploadSchema = z.object({
  checksum: z.string().length(64, 'Checksum must be a 64-char SHA-256 hex string'),
});

export const UpdateDocumentSchema = z.object({
  name: z.string().min(1).max(500).optional(),
  folderId: z.string().min(1).optional(),
});

export const MultipartInitSchema = z.object({
  partCount: z.number().int().min(1).max(10000),
});

export const MultipartCompleteSchema = z.object({
  uploadId: z.string().min(1),
  parts: z.array(
    z.object({
      partNumber: z.number().int().min(1),
      etag: z.string().min(1),
    })
  ).min(1),
});

export const ListDocumentsSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  mimeType: z.string().optional(),
  status: z.enum(['UPLOADING', 'SCANNING', 'AVAILABLE', 'QUARANTINED', 'FAILED']).optional(),
  sort: z.enum(['name', 'createdAt', 'sizeBytes']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export type CreateDocumentInput = z.infer<typeof CreateDocumentSchema>;
export type UploadNewVersionInput = z.infer<typeof UploadNewVersionSchema>;
export type CompleteUploadInput = z.infer<typeof CompleteUploadSchema>;
export type UpdateDocumentInput = z.infer<typeof UpdateDocumentSchema>;
export type MultipartCompleteInput = z.infer<typeof MultipartCompleteSchema>;
export type ListDocumentsInput = z.infer<typeof ListDocumentsSchema>;
