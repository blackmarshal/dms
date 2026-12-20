/**
 * Format bytes to human readable string (KB, MB, GB).
 */
export function formatBytes(bytes: number | string, decimals = 2): string {
  const b = typeof bytes === 'string' ? parseInt(bytes, 10) : bytes;
  if (b === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(b) / Math.log(k));
  return `${parseFloat((b / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

/**
 * Format a date/datetime string to a human-friendly format.
 */
export function formatDate(dateStr: string): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(dateStr));
}

export function formatDateTime(dateStr: string): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(dateStr));
}

/**
 * Get a relative time string (e.g., "2 hours ago").
 */
export function timeAgo(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 7) return formatDate(dateStr);
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'Just now';
}

/**
 * Truncate a string with ellipsis.
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + '...';
}

/**
 * Get file extension from filename.
 */
export function getFileExtension(filename: string): string {
  return filename.split('.').pop()?.toLowerCase() ?? '';
}

/**
 * Get a color class for a MIME type category.
 */
export function getMimeColor(mimeType: string): string {
  if (mimeType.startsWith('image/')) return 'text-emerald-400';
  if (mimeType.startsWith('video/')) return 'text-violet-400';
  if (mimeType.startsWith('audio/')) return 'text-blue-400';
  if (mimeType.includes('pdf')) return 'text-red-400';
  if (mimeType.includes('word') || mimeType.includes('document')) return 'text-blue-400';
  if (mimeType.includes('sheet') || mimeType.includes('excel')) return 'text-green-400';
  if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return 'text-orange-400';
  if (mimeType.includes('zip') || mimeType.includes('compressed')) return 'text-yellow-400';
  return 'text-surface-400';
}

/**
 * Compute SHA-256 checksum of a File object.
 */
export async function computeSHA256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Upload a file to a presigned S3 URL using XMLHttpRequest (for progress tracking).
 * Returns a promise that resolves when upload is complete.
 */
export function uploadToS3WithProgress(
  url: string,
  file: File | Blob,
  mimeType: string,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.setRequestHeader('Content-Type', mimeType);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Upload failed with status ${xhr.status}`));
      }
    };

    xhr.onerror = () => reject(new Error('Upload network error'));
    xhr.send(file);
  });
}

/**
 * Upload a file part in a multipart upload using XHR.
 */
export function uploadPartWithProgress(
  url: string,
  blob: Blob,
  onProgress: (percent: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const etag = xhr.getResponseHeader('ETag') ?? '';
        resolve(etag.replace(/"/g, ''));
      } else {
        reject(new Error(`Part upload failed: ${xhr.status}`));
      }
    };

    xhr.onerror = () => reject(new Error('Part upload network error'));
    xhr.send(blob);
  });
}

export const MULTIPART_THRESHOLD = 100 * 1024 * 1024; // 100 MB
export const MULTIPART_PART_SIZE = 10 * 1024 * 1024; // 10 MB per part
