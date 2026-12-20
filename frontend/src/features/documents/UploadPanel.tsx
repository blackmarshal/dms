import { useCallback, useState } from 'react';
import { useDropzone, type FileRejection } from 'react-dropzone';
import {
  UploadCloud,
  File,
  CheckCircle,
  XCircle,
  Shield,
  Loader2,
  X,
} from 'lucide-react';
import { useCreateDocumentMutation, useGetUploadUrlMutation, useCompleteUploadMutation, useInitMultipartMutation, useCompleteMultipartMutation } from '@/api/documentsApi';
import { ProgressBar } from '@/components/ui/ProgressBar';
import {
  computeSHA256,
  uploadToS3WithProgress,
  uploadPartWithProgress,
  MULTIPART_THRESHOLD,
  MULTIPART_PART_SIZE,
  formatBytes,
} from '@/lib/utils';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { documentsApi } from '@/api/documentsApi';
import { selectAccessToken } from '@/features/auth/authSlice';

// ─── File Upload State Machine (§10.5) ──────────────────────────────────────
export type FileUploadStatus =
  | 'queued'
  | 'uploading'
  | 'scanning'
  | 'available'
  | 'failed'
  | 'quarantined';

interface UploadingFile {
  id: string; // Temp ID before documentId is returned
  documentId?: string;
  file: File;
  status: FileUploadStatus;
  progress: number;
  error?: string;
}

interface UploadPanelProps {
  folderId: string;
  onUploadComplete?: () => void;
}

export function UploadPanel({ folderId, onUploadComplete }: UploadPanelProps) {
  const [files, setFiles] = useState<UploadingFile[]>([]);
  const dispatch = useAppDispatch();
  const accessToken = useAppSelector(selectAccessToken);
  const [createDocument] = useCreateDocumentMutation();
  const [getUploadUrl] = useGetUploadUrlMutation();
  const [completeUpload] = useCompleteUploadMutation();
  const [initMultipart] = useInitMultipartMutation();
  const [completeMultipart] = useCompleteMultipartMutation();

  const updateFile = (id: string, updates: Partial<UploadingFile>) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, ...updates } : f))
    );
  };

  const uploadFile = async (uploadingFile: UploadingFile) => {
    const { file } = uploadingFile;
    const tempId = uploadingFile.id;

    try {
      // Step 1: Create document metadata
      updateFile(tempId, { status: 'uploading', progress: 0 });

      const { doc, version } = await createDocument({
        folderId,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      }).unwrap();

      updateFile(tempId, { documentId: doc.id });

      // ─── Large File: Multipart Upload (§5.2) ──────────────────────────
      if (file.size > MULTIPART_THRESHOLD) {
        const partCount = Math.ceil(file.size / MULTIPART_PART_SIZE);
        const { uploadId, partUrls } = await initMultipart({
          documentId: doc.id,
          partCount,
        }).unwrap();

        const parts: { partNumber: number; etag: string }[] = [];
        let uploadedParts = 0;

        // Upload each part in parallel using XHR (§10.5)
        await Promise.all(
          partUrls.map(async ({ partNumber, url }) => {
            const start = (partNumber - 1) * MULTIPART_PART_SIZE;
            const end = Math.min(start + MULTIPART_PART_SIZE, file.size);
            const blob = file.slice(start, end);

            const etag = await uploadPartWithProgress(url, blob, (partProgress) => {
              const overallProgress = Math.round(
                ((uploadedParts + partProgress / 100) / partCount) * 100
              );
              updateFile(tempId, { progress: overallProgress });
            });

            parts.push({ partNumber, etag });
            uploadedParts++;
          })
        );

        // Complete multipart
        await completeMultipart({
          documentId: doc.id,
          uploadId,
          parts: parts.sort((a, b) => a.partNumber - b.partNumber),
        }).unwrap();
      } else {
        // ─── Standard Upload (§5.1) ─────────────────────────────────────
        // Step 2: Get presigned PUT URL
        const { uploadUrl } = await getUploadUrl(doc.id).unwrap();

        // Step 3: Upload to S3 using XHR for progress tracking (§10.5)
        await uploadToS3WithProgress(
          uploadUrl,
          file,
          file.type || 'application/octet-stream',
          (progress) => updateFile(tempId, { progress })
        );

        // Compute checksum
        const checksum = await computeSHA256(file);

        // Step 4: Complete upload (server verifies S3 HEAD)
        await completeUpload({ id: doc.id, checksum }).unwrap();
      }

      // Step 5: File is now SCANNING (virus scan queued server-side)
      updateFile(tempId, { status: 'scanning', progress: 100 });
      dispatch(documentsApi.util.invalidateTags(['Document', 'Folder', 'Storage']));
      onUploadComplete?.();

      // Poll for status transition (SCANNING → AVAILABLE/QUARANTINED)
      pollForStatus(tempId, doc.id, accessToken);
    } catch (err: unknown) {
      const error = err as { data?: { error?: string } } | Error;
      updateFile(tempId, {
        status: 'failed',
        error:
          'data' in error && error.data?.error
            ? error.data.error
            : 'Upload failed. Please try again.',
      });
    }
  };

  // Poll the document status until it leaves SCANNING
  const pollForStatus = (tempId: string, documentId: string, token: string | null) => {
    const interval = setInterval(async () => {
      try {
        const response = await fetch(`/documents/${documentId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (response.ok) {
          const doc = await response.json() as { status: string };
          if (doc.status === 'AVAILABLE') {
            updateFile(tempId, { status: 'available' });
            dispatch(documentsApi.util.invalidateTags(['Document', 'Folder', 'Storage']));
            onUploadComplete?.();
            clearInterval(interval);
          } else if (doc.status === 'QUARANTINED') {
            updateFile(tempId, { status: 'quarantined', error: 'File quarantined: virus detected' });
            dispatch(documentsApi.util.invalidateTags(['Document', 'Folder', 'Storage']));
            onUploadComplete?.();
            clearInterval(interval);
          } else if (doc.status === 'FAILED') {
            updateFile(tempId, { status: 'failed', error: 'Processing failed' });
            dispatch(documentsApi.util.invalidateTags(['Document', 'Folder', 'Storage']));
            onUploadComplete?.();
            clearInterval(interval);
          }
        }
      } catch {
        clearInterval(interval);
      }
    }, 3000); // Poll every 3 seconds

    // Stop polling after 5 minutes
    setTimeout(() => clearInterval(interval), 300_000);
  };

  const onDrop = useCallback(
    (acceptedFiles: File[], fileRejections: FileRejection[]) => {
      const newFiles: UploadingFile[] = acceptedFiles.map((file) => ({
        id: crypto.randomUUID(),
        file,
        status: 'queued' as FileUploadStatus,
        progress: 0,
      }));

      const rejectedFiles: UploadingFile[] = fileRejections.map(({ file, errors }) => ({
        id: crypto.randomUUID(),
        file,
        status: 'failed' as FileUploadStatus,
        progress: 0,
        error: errors[0]?.code === 'file-too-large' ? 'File exceeds 100 MB limit' : errors[0]?.message || 'Upload rejected',
      }));

      setFiles((prev) => [...prev, ...newFiles, ...rejectedFiles]);

      // Upload accepted files
      newFiles.forEach((f) => uploadFile(f));
    },
    [folderId]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    maxSize: 100 * 1024 * 1024,
    multiple: true,
  });

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  if (files.length === 0) {
    return (
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all duration-200
          ${isDragActive
            ? 'border-primary-500 bg-primary-500/10'
            : 'border-surface-700 hover:border-surface-500 hover:bg-surface-800/50'
          }`}
      >
        <input {...getInputProps()} id="file-upload-input" />
        <UploadCloud
          size={40}
          className={`mx-auto mb-4 ${isDragActive ? 'text-primary-400' : 'text-surface-600'}`}
        />
        <p className="text-sm font-medium text-surface-300 mb-1">
          {isDragActive ? 'Drop files here' : 'Drag & drop files here'}
        </p>
        <p className="text-xs text-surface-500">
          or click to browse. Any file format supported — up to 100 MB per file.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Dropzone (compact) */}
      <div
        {...getRootProps()}
        className="border border-dashed border-surface-700 rounded-lg p-4 text-center cursor-pointer hover:border-surface-500 hover:bg-surface-800/30 transition-all duration-200"
      >
        <input {...getInputProps()} />
        <div className="flex items-center justify-center gap-2 text-xs text-surface-400">
          <UploadCloud size={16} className="text-primary-400" />
          <span>Drop more files to upload (any format — max 100 MB per file)</span>
        </div>
      </div>

      {/* File list */}
      <div className="space-y-2">
        {files.map((f) => (
          <FileItem
            key={f.id}
            file={f}
            onRemove={() => removeFile(f.id)}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Individual File Item ─────────────────────────────────────────────────────

function FileItem({
  file,
  onRemove,
}: {
  file: UploadingFile;
  onRemove: () => void;
}) {
  const statusConfig = {
    queued: {
      label: 'Queued',
      color: 'text-surface-400',
      icon: <Loader2 size={14} className="animate-spin opacity-50" />,
    },
    uploading: {
      label: `Uploading ${file.progress}%`,
      color: 'text-primary-400',
      icon: <UploadCloud size={14} />,
    },
    scanning: {
      label: 'Scanning for viruses...',
      color: 'text-amber-400 scanning-pulse',
      icon: <Shield size={14} />,
    },
    available: {
      label: 'Ready',
      color: 'text-emerald-400',
      icon: <CheckCircle size={14} />,
    },
    failed: {
      label: file.error ?? 'Failed',
      color: 'text-red-400',
      icon: <XCircle size={14} />,
    },
    quarantined: {
      label: 'Quarantined — virus detected',
      color: 'text-red-500',
      icon: <XCircle size={14} />,
    },
  };

  const config = statusConfig[file.status];

  return (
    <div className="flex items-center gap-3 p-3 bg-surface-800/60 rounded-lg border border-surface-700/50">
      {/* File icon */}
      <div className="w-9 h-9 rounded-lg bg-surface-700 flex items-center justify-center shrink-0">
        <File size={18} className="text-surface-400" />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-surface-200 truncate">
            {file.file.name}
          </p>
          <span className="text-xs text-surface-500 shrink-0">
            {formatBytes(file.file.size)}
          </span>
        </div>

        {/* Status */}
        <div className={`flex items-center gap-1.5 mt-1 text-xs ${config.color}`}>
          {config.icon}
          <span>{config.label}</span>
        </div>

        {/* Progress bar — only during uploading */}
        {file.status === 'uploading' && (
          <div className="mt-2">
            <ProgressBar value={file.progress} size="sm" />
          </div>
        )}
      </div>

      {/* Remove button */}
      {(file.status === 'available' || file.status === 'failed' || file.status === 'quarantined') && (
        <button
          onClick={onRemove}
          className="btn-ghost p-1 text-surface-600 hover:text-surface-300 shrink-0"
          aria-label="Remove from list"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
