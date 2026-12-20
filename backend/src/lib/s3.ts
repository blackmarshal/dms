import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '@/config/env';
import { logger } from './logger';

import {
  CreateBucketCommand,
  PutBucketCorsCommand,
} from '@aws-sdk/client-s3';

// ─── S3 Client ──────────────────────────────────────────────────────────────
export const s3Client = new S3Client({
  region: env.S3_REGION,
  ...(env.S3_ENDPOINT
    ? {
        endpoint: env.S3_ENDPOINT,
        forcePathStyle: env.S3_FORCE_PATH_STYLE, // Required for MinIO
      }
    : {}),
  credentials: {
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
  },
});

/**
 * Initialize S3 bucket and CORS rules for direct browser presigned uploads.
 */
export async function initS3Storage(): Promise<void> {
  const bucket = env.S3_BUCKET;
  try {
    await s3Client.send(new CreateBucketCommand({ Bucket: bucket }));
    logger.info({ bucket }, '✅ Created S3 bucket');
  } catch (err: any) {
    if (err.name !== 'BucketAlreadyOwnedByYou' && err.name !== 'BucketAlreadyExists') {
      logger.debug({ message: err?.message || err }, 'S3 Bucket note');
    }
  }

  try {
    await s3Client.send(
      new PutBucketCorsCommand({
        Bucket: bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedHeaders: ['*'],
              AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'],
              AllowedOrigins: ['*'],
              ExposeHeaders: ['ETag'],
              MaxAgeSeconds: 3000,
            },
          ],
        },
      })
    );
    logger.info({ bucket }, '✅ Configured S3 bucket CORS rules');
  } catch (err: any) {
    logger.info({ bucket }, 'ℹ️ S3 CORS configuration skipped (MinIO native defaults applied)');
  }
}

// ─── Presigned URLs ──────────────────────────────────────────────────────────

/**
 * Generate a presigned PUT URL for direct browser upload to S3.
 * Content-Type is locked to the provided mimeType (§5.1 spec).
 */
export async function generatePresignedPutUrl(
  key: string,
  mimeType: string,
  expiresIn = 3600
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: key,
    ContentType: mimeType,
  });
  return getSignedUrl(s3Client, command, { expiresIn });
}

/**
 * Generate a presigned GET URL for downloading a file.
 * TTL is 60 seconds per spec §5.1.
 */
export async function generatePresignedGetUrl(
  key: string,
  expiresIn = env.PRESIGNED_DOWNLOAD_TTL_SECONDS
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: key,
  });
  return getSignedUrl(s3Client, command, { expiresIn });
}

// ─── Object Operations ────────────────────────────────────────────────────────

/**
 * HEAD an S3 object to verify existence, size, and content-type.
 * Used during complete-upload to re-verify (§11 security).
 */
export async function headS3Object(
  key: string
): Promise<{ contentLength: number; contentType: string } | null> {
  try {
    const response = await s3Client.send(
      new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key })
    );
    return {
      contentLength: response.ContentLength ?? 0,
      contentType: response.ContentType ?? '',
    };
  } catch {
    return null;
  }
}

/**
 * Delete a single S3 object (used by cleanup worker).
 */
export async function deleteS3Object(key: string): Promise<void> {
  await s3Client.send(
    new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key })
  );
}

/**
 * Get a readable stream of an S3 object (used by virus scan worker).
 */
export async function getS3ObjectStream(key: string) {
  const response = await s3Client.send(
    new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key })
  );
  return response.Body;
}

// ─── Multipart Upload (§5.2) ─────────────────────────────────────────────────

/**
 * Initiate a multipart upload and return the UploadId.
 */
export async function createMultipartUpload(
  key: string,
  mimeType: string
): Promise<string> {
  const response = await s3Client.send(
    new CreateMultipartUploadCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      ContentType: mimeType,
    })
  );
  if (!response.UploadId) throw new Error('Failed to initiate multipart upload');
  return response.UploadId;
}

/**
 * Generate a presigned URL for uploading a single part.
 */
export async function generatePresignedPartUrl(
  key: string,
  uploadId: string,
  partNumber: number,
  expiresIn = 3600
): Promise<string> {
  const command = new UploadPartCommand({
    Bucket: env.S3_BUCKET,
    Key: key,
    UploadId: uploadId,
    PartNumber: partNumber,
  });
  return getSignedUrl(s3Client, command, { expiresIn });
}

/**
 * Complete a multipart upload after all parts have been uploaded.
 */
export async function completeMultipartUpload(
  key: string,
  uploadId: string,
  parts: { PartNumber: number; ETag: string }[]
): Promise<void> {
  await s3Client.send(
    new CompleteMultipartUploadCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: parts },
    })
  );
}

/**
 * Abort a multipart upload (cleanup on failure).
 */
export async function abortMultipartUpload(
  key: string,
  uploadId: string
): Promise<void> {
  await s3Client.send(
    new AbortMultipartUploadCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      UploadId: uploadId,
    })
  );
}

/**
 * Build the S3 key for a document version.
 */
export function buildS3Key(
  documentId: string,
  versionNumber: number,
  filename: string
): string {
  return `documents/${documentId}/v${versionNumber}/${filename}`;
}

export function buildThumbnailKey(documentId: string): string {
  return `thumbnails/${documentId}.webp`;
}
