import { Request, Response, NextFunction } from 'express';
import {
  CreateDocumentSchema,
  UploadNewVersionSchema,
  CompleteUploadSchema,
  UpdateDocumentSchema,
  MultipartInitSchema,
  MultipartCompleteSchema,
  ListDocumentsSchema,
} from './document.schema';
import {
  listDocuments,
  getDocument,
  createDocument,
  getUploadUrl,
  completeUpload,
  getDownloadUrl,
  updateDocument,
  deleteDocument,
  listVersions,
  uploadNewVersion,
  restoreVersion,
  initMultipart,
  getMultipartUrls,
  completeMultipart,
} from './document.service';

export async function listDocumentsController(req: Request, res: Response, next: NextFunction) {
  try {
    const query = ListDocumentsSchema.parse(req.query);
    const result = await listDocuments(req.params.id, req.user!.id, req.user!.role, query);
    res.json(result);
  } catch (err) { next(err); }
}

export async function getDocumentController(req: Request, res: Response, next: NextFunction) {
  try {
    const doc = await getDocument(req.params.id, req.user!.id, req.user!.role);
    res.json(doc);
  } catch (err) { next(err); }
}

export async function createDocumentController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = CreateDocumentSchema.parse(req.body);
    const result = await createDocument(body, req.user!.id, req.user!.role);
    res.status(201).json(result);
  } catch (err) { next(err); }
}

export async function getUploadUrlController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await getUploadUrl(req.params.id, req.user!.id);
    res.json(result);
  } catch (err) { next(err); }
}

export async function completeUploadController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = CompleteUploadSchema.parse(req.body);
    const result = await completeUpload(req.params.id, body, req.user!.id);
    res.json(result);
  } catch (err) { next(err); }
}

export async function getDownloadUrlController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await getDownloadUrl(req.params.id, req.user!.id, req.user!.role);
    res.json(result);
  } catch (err) { next(err); }
}

export async function updateDocumentController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = UpdateDocumentSchema.parse(req.body);
    const doc = await updateDocument(req.params.id, body, req.user!.id, req.user!.role);
    res.json(doc);
  } catch (err) { next(err); }
}

export async function deleteDocumentController(req: Request, res: Response, next: NextFunction) {
  try {
    await deleteDocument(req.params.id, req.user!.id, req.user!.role);
    res.status(204).send();
  } catch (err) { next(err); }
}

export async function listVersionsController(req: Request, res: Response, next: NextFunction) {
  try {
    const versions = await listVersions(req.params.id, req.user!.id, req.user!.role);
    res.json(versions);
  } catch (err) { next(err); }
}

export async function uploadNewVersionController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = UploadNewVersionSchema.parse(req.body);
    const result = await uploadNewVersion(req.params.id, body, req.user!.id, req.user!.role);
    res.status(201).json(result);
  } catch (err) { next(err); }
}

export async function restoreVersionController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await restoreVersion(
      req.params.id,
      req.params.versionId,
      req.user!.id,
      req.user!.role
    );
    res.json(result);
  } catch (err) { next(err); }
}

export async function initMultipartController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = MultipartInitSchema.parse(req.body);
    const result = await initMultipart(req.params.id, req.user!.id);
    const urls = await getMultipartUrls(req.params.id, result.uploadId, body.partCount);
    res.json({ ...result, partUrls: urls });
  } catch (err) { next(err); }
}

export async function completeMultipartController(req: Request, res: Response, next: NextFunction) {
  try {
    const body = MultipartCompleteSchema.parse(req.body);
    const result = await completeMultipart(req.params.id, body, req.user!.id);
    res.json(result);
  } catch (err) { next(err); }
}
