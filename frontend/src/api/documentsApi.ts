import { baseApi } from './baseApi';

export type DocumentStatus =
  | 'UPLOADING'
  | 'SCANNING'
  | 'AVAILABLE'
  | 'QUARANTINED'
  | 'FAILED';

export interface Document {
  id: string;
  folderId: string;
  name: string;
  currentVersionId: string | null;
  status: DocumentStatus;
  createdById: string;
  createdAt: string;
  deletedAt: string | null;
  currentVersion?: DocumentVersion | null;
  folder?: { id: string; name: string };
}

export interface DocumentVersion {
  id: string;
  documentId: string;
  versionNumber: number;
  s3Key: string;
  mimeType: string;
  sizeBytes: string; // BigInt comes as string from JSON
  checksum: string;
  uploadedById: string;
  uploadedBy?: { id: string; name: string };
  changeNote: string | null;
  createdAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
  hasNextPage: boolean;
}

export const documentsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listDocuments: builder.query<
      PaginatedResult<Document>,
      {
        folderId: string;
        cursor?: string;
        limit?: number;
        sort?: string;
        order?: string;
        mimeType?: string;
        status?: DocumentStatus;
      }
    >({
      query: ({ folderId, ...params }) => ({
        url: `/folders/${folderId}/documents`,
        params,
      }),
      providesTags: (result, _, { folderId }) =>
        result
          ? [
              ...result.items.map(({ id }) => ({
                type: 'Document' as const,
                id,
              })),
              { type: 'Document', id: `FOLDER_${folderId}` },
              'Document',
            ]
          : [{ type: 'Document', id: `FOLDER_${folderId}` }, 'Document'],
    }),

    getDocument: builder.query<Document, string>({
      query: (id) => `/documents/${id}`,
      providesTags: (_, __, id) => [{ type: 'Document', id }],
    }),

    createDocument: builder.mutation<
      { doc: Document; version: DocumentVersion },
      {
        folderId: string;
        name: string;
        mimeType: string;
        sizeBytes: number;
        changeNote?: string;
      }
    >({
      query: (body) => ({ url: '/documents', method: 'POST', body }),
      invalidatesTags: (_, __, { folderId }) => [
        { type: 'Document', id: `FOLDER_${folderId}` },
        { type: 'Folder', id: folderId },
        { type: 'Folder', id: 'root' },
        'Document',
        'Folder',
        'Storage',
      ],
    }),

    getUploadUrl: builder.mutation<
      { uploadUrl: string; s3Key: string; versionId: string },
      string
    >({
      query: (id) => ({ url: `/documents/${id}/upload-url`, method: 'POST' }),
    }),

    completeUpload: builder.mutation<
      { status: DocumentStatus },
      { id: string; checksum: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/documents/${id}/complete-upload`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_, __, { id }) => [
        { type: 'Document', id },
        'Document',
        'Folder',
        'Storage',
      ],
    }),

    getDownloadUrl: builder.mutation<
      { downloadUrl: string; expiresInSeconds: number },
      string
    >({
      query: (id) => ({ url: `/documents/${id}/download-url`, method: 'GET' }),
    }),

    updateDocument: builder.mutation<
      Document,
      { id: string; name?: string; folderId?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/documents/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (_, __, { id }) => [
        { type: 'Document', id },
        'Document',
        'Folder',
      ],
    }),

    deleteDocument: builder.mutation<void, string>({
      query: (id) => ({ url: `/documents/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Document', 'Folder', 'Storage'],
    }),

    listVersions: builder.query<DocumentVersion[], string>({
      query: (id) => `/documents/${id}/versions`,
      providesTags: (_, __, id) => [{ type: 'DocumentVersion', id }],
    }),

    restoreVersion: builder.mutation<
      { message: string },
      { documentId: string; versionId: string }
    >({
      query: ({ documentId, versionId }) => ({
        url: `/documents/${documentId}/versions/${versionId}/restore`,
        method: 'POST',
      }),
      invalidatesTags: (_, __, { documentId }) => [
        { type: 'Document', id: documentId },
        'Document',
      ],
    }),

    uploadNewVersion: builder.mutation<
      { version: DocumentVersion; uploadUrl: string },
      {
        documentId: string;
        mimeType: string;
        sizeBytes: number;
        changeNote?: string;
      }
    >({
      query: ({ documentId, ...body }) => ({
        url: `/documents/${documentId}/versions`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_, __, { documentId }) => [
        { type: 'Document', id: documentId },
        'Document',
        'Storage',
      ],
    }),

    initMultipart: builder.mutation<
      { uploadId: string; s3Key: string; partUrls: { partNumber: number; url: string }[] },
      { documentId: string; partCount: number }
    >({
      query: ({ documentId, partCount }) => ({
        url: `/documents/${documentId}/multipart-init`,
        method: 'POST',
        body: { partCount },
      }),
    }),

    completeMultipart: builder.mutation<
      { status: DocumentStatus },
      {
        documentId: string;
        uploadId: string;
        parts: { partNumber: number; etag: string }[];
      }
    >({
      query: ({ documentId, ...body }) => ({
        url: `/documents/${documentId}/multipart-complete`,
        method: 'POST',
        body,
      }),
    }),
  }),
});

export const {
  useListDocumentsQuery,
  useGetDocumentQuery,
  useCreateDocumentMutation,
  useGetUploadUrlMutation,
  useCompleteUploadMutation,
  useGetDownloadUrlMutation,
  useUpdateDocumentMutation,
  useDeleteDocumentMutation,
  useListVersionsQuery,
  useRestoreVersionMutation,
  useUploadNewVersionMutation,
  useInitMultipartMutation,
  useCompleteMultipartMutation,
} = documentsApi;
