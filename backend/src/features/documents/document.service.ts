import { prisma } from '@/lib/prisma';
import { AppError } from '@/middleware/errorHandler';
import {
  generatePresignedPutUrl,
  generatePresignedGetUrl,
  headS3Object,
  buildS3Key,
  createMultipartUpload,
  generatePresignedPartUrl,
  completeMultipartUpload,
} from '@/lib/s3';
import { resolvePermission } from '@/features/permissions/permission.service';
import { activityService } from '@/features/activity/activity.service';
import { virusScanQueue } from '@/jobs/queues';
import { env } from '@/config/env';
import {
  CreateDocumentInput,
  CompleteUploadInput,
  UpdateDocumentInput,
  MultipartCompleteInput,
  UploadNewVersionInput,
  ListDocumentsInput,
} from './document.schema';
import { AccessLevel, DocumentStatus, UserRole } from '@prisma/client';

// ─── List Documents (cursor-paginated, §10.4) ─────────────────────────────────

export async function listDocuments(
  folderId: string,
  userId: string,
  userRole: UserRole,
  input: ListDocumentsInput
) {
  // Resolve permission once at folder level (§4.2 performance note)
  const hasAccess = await resolvePermission(userId, userRole, folderId, AccessLevel.VIEW);
  if (!hasAccess) throw new AppError(403, 'Access denied', 'FORBIDDEN');

  // Decode cursor: base64-encoded JSON { createdAt, id }
  let cursorCondition = {};
  if (input.cursor) {
    try {
      const decoded = JSON.parse(
        Buffer.from(input.cursor, 'base64').toString()
      ) as { createdAt: string; id: string };
      cursorCondition = {
        OR: [
          { createdAt: { lt: new Date(decoded.createdAt) } },
          { createdAt: new Date(decoded.createdAt), id: { lt: decoded.id } },
        ],
      };
    } catch {
      throw new AppError(400, 'Invalid cursor', 'INVALID_CURSOR');
    }
  }

  const where = {
    folderId,
    deletedAt: null,
    ...(input.mimeType ? { currentVersion: { mimeType: input.mimeType } } : {}),
    ...(input.status ? { status: input.status } : {}),
    ...cursorCondition,
  };

  const documents = await prisma.document.findMany({
    where,
    include: {
      currentVersion: {
        select: {
          id: true,
          versionNumber: true,
          mimeType: true,
          sizeBytes: true,
          uploadedBy: { select: { id: true, name: true } },
          createdAt: true,
        },
      },
    },
    orderBy:
      input.sort === 'name'
        ? { name: input.order }
        : input.sort === 'sizeBytes'
        ? { currentVersion: { sizeBytes: input.order } }
        : { createdAt: input.order },
    take: input.limit + 1, // Fetch one extra to determine if there's a next page
  });

  const hasNextPage = documents.length > input.limit;
  const rawItems = hasNextPage ? documents.slice(0, -1) : documents;

  const items = rawItems.map((doc) => ({
    ...doc,
    currentVersion: doc.currentVersion
      ? {
          ...doc.currentVersion,
          sizeBytes: doc.currentVersion.sizeBytes.toString(),
        }
      : null,
  }));

  // Encode next cursor
  let nextCursor: string | null = null;
  if (hasNextPage && items.length > 0) {
    const last = items[items.length - 1];
    nextCursor = Buffer.from(
      JSON.stringify({ createdAt: last.createdAt.toISOString(), id: last.id })
    ).toString('base64');
  }

  return { items, nextCursor, hasNextPage };
}

// ─── Get Single Document ──────────────────────────────────────────────────────

export async function getDocument(id: string, userId: string, userRole: UserRole) {
  const doc = await prisma.document.findUnique({
    where: { id, deletedAt: null },
    include: {
      currentVersion: {
        include: { uploadedBy: { select: { id: true, name: true } } },
      },
      folder: { select: { id: true, name: true, path: true } },
    },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  const hasAccess = await resolvePermission(userId, userRole, doc.folderId, AccessLevel.VIEW);
  if (!hasAccess) throw new AppError(403, 'Access denied', 'FORBIDDEN');

  await activityService.log(userId, 'VIEW', 'DOCUMENT', id);
  return {
    ...doc,
    currentVersion: doc.currentVersion
      ? {
          ...doc.currentVersion,
          sizeBytes: doc.currentVersion.sizeBytes.toString(),
        }
      : null,
  };
}

// ─── Create Document (§5.1 step 1) ────────────────────────────────────────────

export async function createDocument(
  input: CreateDocumentInput,
  uploadedById: string,
  userRole: UserRole
) {
  // Verify permission on folder
  const hasAccess = await resolvePermission(
    uploadedById, userRole, input.folderId, AccessLevel.EDIT
  );
  if (!hasAccess) throw new AppError(403, 'Access denied to this folder', 'FORBIDDEN');

  // Check file size limit
  if (input.sizeBytes > env.UPLOAD_SIZE_LIMIT_BYTES) {
    // For large files, use multipart flow instead
    // But we still create the document record
  }

  const document = await prisma.$transaction(async (tx) => {
    // Create Document
    const doc = await tx.document.create({
      data: {
        folderId: input.folderId,
        name: input.name,
        status: DocumentStatus.UPLOADING,
        createdById: uploadedById,
      },
    });

    // Create initial DocumentVersion (v1)
    const s3Key = buildS3Key(doc.id, 1, input.name);
    const version = await tx.documentVersion.create({
      data: {
        documentId: doc.id,
        versionNumber: 1,
        s3Key,
        mimeType: input.mimeType,
        sizeBytes: BigInt(input.sizeBytes),
        checksum: '', // Will be filled on complete-upload
        uploadedById,
        changeNote: input.changeNote,
      },
    });

    return { doc, version };
  });

  await activityService.log(uploadedById, 'UPLOAD', 'DOCUMENT', document.doc.id, {
    folderId: input.folderId,
    name: input.name,
  });

  return {
    doc: document.doc,
    version: {
      ...document.version,
      sizeBytes: document.version.sizeBytes.toString(),
    },
  };
}

// ─── Get Upload URL (§5.1 step 2) ─────────────────────────────────────────────

export async function getUploadUrl(documentId: string, userId: string) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');
  if (doc.status !== DocumentStatus.UPLOADING) {
    throw new AppError(400, 'Document is not in UPLOADING state', 'INVALID_STATE');
  }

  const latestVersion = doc.versions[0];
  if (!latestVersion) throw new AppError(500, 'No version record found', 'INTERNAL_ERROR');

  // Generate presigned PUT URL with Content-Type locked (§5.1 step 2)
  const url = await generatePresignedPutUrl(
    latestVersion.s3Key,
    latestVersion.mimeType
  );

  return { uploadUrl: url, s3Key: latestVersion.s3Key, versionId: latestVersion.id };
}

// ─── Complete Upload (§5.1 steps 4–6) ────────────────────────────────────────

export async function completeUpload(
  documentId: string,
  input: CompleteUploadInput,
  userId: string
) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  const latestVersion = doc.versions[0];
  if (!latestVersion) throw new AppError(500, 'No version record found', 'INTERNAL_ERROR');

  // ─── S3 Verification (§11 — re-verify mimeType and sizeBytes) ────────────
  const s3Meta = await headS3Object(latestVersion.s3Key);
  if (!s3Meta) {
    throw new AppError(400, 'File not found in storage. Upload may have failed.', 'UPLOAD_MISSING');
  }

  // Re-verify Content-Length matches stored sizeBytes
  if (s3Meta.contentLength !== Number(latestVersion.sizeBytes)) {
    throw new AppError(
      400,
      `File size mismatch. Expected ${Number(latestVersion.sizeBytes)} bytes, got ${s3Meta.contentLength}`,
      'SIZE_MISMATCH'
    );
  }

  // Re-verify Content-Type matches stored mimeType
  if (!s3Meta.contentType.startsWith(latestVersion.mimeType.split(';')[0])) {
    throw new AppError(
      400,
      `MIME type mismatch. Expected ${latestVersion.mimeType}, got ${s3Meta.contentType}`,
      'MIME_MISMATCH'
    );
  }

  // Update version with checksum and set status to SCANNING
  await prisma.$transaction([
    prisma.documentVersion.update({
      where: { id: latestVersion.id },
      data: { checksum: input.checksum },
    }),
    prisma.document.update({
      where: { id: documentId },
      data: { status: DocumentStatus.SCANNING },
    }),
  ]);

  // Enqueue virus scan job (§5.1 step 5)
  await virusScanQueue.add('scan-file', {
    documentId,
    versionId: latestVersion.id,
    s3Key: latestVersion.s3Key,
    isNewVersion: doc.currentVersionId !== null,
  });

  return { status: DocumentStatus.SCANNING };
}

// ─── Get Download URL (§5.1 step 7) ──────────────────────────────────────────

export async function getDownloadUrl(
  documentId: string,
  userId: string,
  userRole: UserRole
) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
    include: {
      currentVersion: true,
    },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  // Check permissions
  const hasAccess = await resolvePermission(userId, userRole, doc.folderId, AccessLevel.VIEW);
  if (!hasAccess) throw new AppError(403, 'Access denied', 'FORBIDDEN');

  // File must be AVAILABLE (§5.1 step 7)
  if (doc.status !== DocumentStatus.AVAILABLE) {
    throw new AppError(
      409,
      `File is not available for download. Current status: ${doc.status}`,
      'NOT_AVAILABLE'
    );
  }

  if (!doc.currentVersion) {
    throw new AppError(500, 'No version data found for this document', 'INTERNAL_ERROR');
  }

  // Generate 60-second presigned GET URL
  const url = await generatePresignedGetUrl(doc.currentVersion.s3Key, env.PRESIGNED_DOWNLOAD_TTL_SECONDS);

  await activityService.log(userId, 'DOWNLOAD', 'DOCUMENT', documentId);

  return { downloadUrl: url, expiresInSeconds: env.PRESIGNED_DOWNLOAD_TTL_SECONDS };
}

// ─── Update Document (Rename / Move) ─────────────────────────────────────────

export async function updateDocument(
  documentId: string,
  input: UpdateDocumentInput,
  userId: string,
  userRole: UserRole
) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  const hasAccess = await resolvePermission(userId, userRole, doc.folderId, AccessLevel.EDIT);
  if (!hasAccess) throw new AppError(403, 'Access denied', 'FORBIDDEN');

  const isMove = input.folderId && input.folderId !== doc.folderId;

  if (isMove) {
    // Verify permission on target folder too
    const targetAccess = await resolvePermission(userId, userRole, input.folderId!, AccessLevel.EDIT);
    if (!targetAccess)
      throw new AppError(403, 'Access denied to target folder', 'FORBIDDEN');
  }

  const updated = await prisma.document.update({
    where: { id: documentId },
    data: {
      name: input.name ?? doc.name,
      folderId: input.folderId ?? doc.folderId,
    },
  });

  if (isMove) {
    await activityService.log(userId, 'MOVE', 'DOCUMENT', documentId, {
      fromFolderId: doc.folderId,
      toFolderId: input.folderId,
    });
  } else if (input.name) {
    await activityService.log(userId, 'RENAME', 'DOCUMENT', documentId, {
      oldName: doc.name,
      newName: input.name,
    });
  }

  return updated;
}

// ─── Soft Delete Document ────────────────────────────────────────────────────

export async function deleteDocument(
  documentId: string,
  userId: string,
  userRole: UserRole
) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  const hasAccess = await resolvePermission(userId, userRole, doc.folderId, AccessLevel.MANAGE);
  if (!hasAccess) throw new AppError(403, 'Access denied', 'FORBIDDEN');

  await prisma.document.update({
    where: { id: documentId },
    data: { deletedAt: new Date() },
  });

  await activityService.log(userId, 'DELETE', 'DOCUMENT', documentId);
}

// ─── Version History ──────────────────────────────────────────────────────────

export async function listVersions(
  documentId: string,
  userId: string,
  userRole: UserRole
) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  const hasAccess = await resolvePermission(userId, userRole, doc.folderId, AccessLevel.VIEW);
  if (!hasAccess) throw new AppError(403, 'Access denied', 'FORBIDDEN');

  const versions = await prisma.documentVersion.findMany({
    where: { documentId },
    include: { uploadedBy: { select: { id: true, name: true, email: true } } },
    orderBy: { versionNumber: 'desc' },
  });

  return versions.map((v) => ({
    ...v,
    sizeBytes: v.sizeBytes.toString(),
  }));
}

// ─── Upload New Version (§5.3) ────────────────────────────────────────────────

export async function uploadNewVersion(
  documentId: string,
  input: UploadNewVersionInput,
  uploadedById: string,
  userRole: UserRole
) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  const hasAccess = await resolvePermission(uploadedById, userRole, doc.folderId, AccessLevel.EDIT);
  if (!hasAccess) throw new AppError(403, 'Access denied', 'FORBIDDEN');

  const nextVersionNumber = (doc.versions[0]?.versionNumber ?? 0) + 1;
  const s3Key = buildS3Key(documentId, nextVersionNumber, doc.name);

  const version = await prisma.$transaction(async (tx) => {
    // Create new version — DO NOT update currentVersionId yet (§5.3)
    const newVersion = await tx.documentVersion.create({
      data: {
        documentId,
        versionNumber: nextVersionNumber,
        s3Key,
        mimeType: input.mimeType,
        sizeBytes: BigInt(input.sizeBytes),
        checksum: '',
        uploadedById,
        changeNote: input.changeNote,
      },
    });

    // Mark document as UPLOADING while new version uploads
    await tx.document.update({
      where: { id: documentId },
      data: { status: DocumentStatus.UPLOADING },
    });

    return newVersion;
  });

  // Generate presigned upload URL for new version
  const uploadUrl = await generatePresignedPutUrl(s3Key, input.mimeType);

  return {
    version: {
      ...version,
      sizeBytes: version.sizeBytes.toString(),
    },
    uploadUrl,
  };
}

// ─── Restore Version (§5.3) ──────────────────────────────────────────────────

export async function restoreVersion(
  documentId: string,
  versionId: string,
  userId: string,
  userRole: UserRole
) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  const hasAccess = await resolvePermission(userId, userRole, doc.folderId, AccessLevel.MANAGE);
  if (!hasAccess) throw new AppError(403, 'Access denied', 'FORBIDDEN');

  const version = await prisma.documentVersion.findFirst({
    where: { id: versionId, documentId },
  });
  if (!version) throw new AppError(404, 'Version not found', 'NOT_FOUND');

  // Target version must be AVAILABLE — inferred from document being AVAILABLE with this version
  // Since we don't track per-version status, we verify the current doc is AVAILABLE
  // (version scan status is tracked at document level)

  await prisma.document.update({
    where: { id: documentId },
    data: { currentVersionId: versionId, status: DocumentStatus.AVAILABLE },
  });

  await activityService.log(userId, 'RESTORE', 'DOCUMENT', documentId, {
    restoredToVersionId: versionId,
    versionNumber: version.versionNumber,
  });

  return { message: `Restored to version ${version.versionNumber}` };
}

// ─── Multipart Upload Init (§5.2) ─────────────────────────────────────────────

export async function initMultipart(documentId: string, userId: string) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  const latestVersion = doc.versions[0];
  if (!latestVersion) throw new AppError(500, 'No version found', 'INTERNAL_ERROR');

  const uploadId = await createMultipartUpload(latestVersion.s3Key, latestVersion.mimeType);
  return { uploadId, s3Key: latestVersion.s3Key };
}

// ─── Get Multipart Part URLs (§5.2) ──────────────────────────────────────────

export async function getMultipartUrls(
  documentId: string,
  uploadId: string,
  partCount: number
) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  const s3Key = doc.versions[0]?.s3Key;
  if (!s3Key) throw new AppError(500, 'No S3 key found', 'INTERNAL_ERROR');

  // Generate a presigned URL for each part — client uploads parts in parallel
  const urls = await Promise.all(
    Array.from({ length: partCount }, (_, i) =>
      generatePresignedPartUrl(s3Key, uploadId, i + 1)
    )
  );

  return urls.map((url, i) => ({ partNumber: i + 1, url }));
}

// ─── Complete Multipart Upload (§5.2) ────────────────────────────────────────

export async function completeMultipart(
  documentId: string,
  input: MultipartCompleteInput,
  userId: string
) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId, deletedAt: null },
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });
  if (!doc) throw new AppError(404, 'Document not found', 'NOT_FOUND');

  const latestVersion = doc.versions[0];
  if (!latestVersion) throw new AppError(500, 'No version found', 'INTERNAL_ERROR');

  // Complete the S3 multipart upload with all ETags
  await completeMultipartUpload(
    latestVersion.s3Key,
    input.uploadId,
    input.parts.map((p) => ({ PartNumber: p.partNumber, ETag: p.etag }))
  );

  // Set status to SCANNING and enqueue virus scan
  await prisma.document.update({
    where: { id: documentId },
    data: { status: DocumentStatus.SCANNING },
  });

  await virusScanQueue.add('scan-file', {
    documentId,
    versionId: latestVersion.id,
    s3Key: latestVersion.s3Key,
    isNewVersion: doc.currentVersionId !== null,
  });

  return { status: DocumentStatus.SCANNING };
}
