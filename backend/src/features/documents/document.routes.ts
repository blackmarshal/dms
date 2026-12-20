import { Router } from 'express';
import { authenticate } from '@/middleware/auth';
import {
  listDocumentsController,
  getDocumentController,
  createDocumentController,
  getUploadUrlController,
  completeUploadController,
  getDownloadUrlController,
  updateDocumentController,
  deleteDocumentController,
  listVersionsController,
  uploadNewVersionController,
  restoreVersionController,
  initMultipartController,
  completeMultipartController,
} from './document.controller';

export const documentRouter = Router();

documentRouter.use(authenticate);

// All document CRUD (permission resolved inside service/controller for documents)
documentRouter.post('/', createDocumentController);
documentRouter.get('/:id', getDocumentController);
documentRouter.patch('/:id', updateDocumentController);
documentRouter.delete('/:id', deleteDocumentController);

// Upload pipeline (§5.1)
documentRouter.post('/:id/upload-url', getUploadUrlController);
documentRouter.post('/:id/complete-upload', completeUploadController);
documentRouter.get('/:id/download-url', getDownloadUrlController);

// Version management (§5.3)
documentRouter.get('/:id/versions', listVersionsController);
documentRouter.post('/:id/versions', uploadNewVersionController);
documentRouter.post('/:id/versions/:versionId/restore', restoreVersionController);

// Multipart upload (§5.2) — large files > 100MB
documentRouter.post('/:id/multipart-init', initMultipartController);
documentRouter.post('/:id/multipart-complete', completeMultipartController);

// ─── Folder-scoped document listing (§8) ────────────────────────────────────
// Also exported separately for folder router to mount at /folders/:id/documents
export { listDocumentsController };
