import { baseApi } from './baseApi';

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  path: string;
  ownerId: string;
  createdAt: string;
  deletedAt: string | null;
  breadcrumbs: { id: string; name: string }[];
  _count: { children: number; documents: number };
}

export interface Permission {
  id: string;
  folderId: string;
  userId: string | null;
  role: string | null;
  level: 'VIEW' | 'EDIT' | 'MANAGE';
  user?: { id: string; name: string; email: string } | null;
}

export const foldersApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getFolder: builder.query<{ folder: Folder; children: Folder[] }, string>({
      query: (id) => `/folders/${id}`,
      providesTags: (result, _, id) =>
        result
          ? [{ type: 'Folder', id }, 'Folder']
          : ['Folder'],
    }),

    createFolder: builder.mutation<
      Folder,
      { name: string; parentId?: string }
    >({
      query: (body) => ({ url: '/folders', method: 'POST', body }),
      invalidatesTags: (_, __, { parentId }) => [
        { type: 'Folder', id: parentId ?? 'root' },
        { type: 'Folder', id: 'root' },
        'Folder',
      ],
    }),

    updateFolder: builder.mutation<
      Folder,
      { id: string; name?: string; parentId?: string | null }
    >({
      query: ({ id, ...body }) => ({
        url: `/folders/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (_, __, { id }) => [{ type: 'Folder', id }, 'Folder'],
    }),

    deleteFolder: builder.mutation<void, string>({
      query: (id) => ({ url: `/folders/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Folder'],
    }),

    getFolderPermissions: builder.query<Permission[], string>({
      query: (id) => `/folders/${id}/permissions`,
      providesTags: (_, __, id) => [{ type: 'Permission', id }],
    }),

    addFolderPermission: builder.mutation<
      Permission,
      {
        folderId: string;
        userId?: string;
        role?: string;
        level: 'VIEW' | 'EDIT' | 'MANAGE';
      }
    >({
      query: ({ folderId, ...body }) => ({
        url: `/folders/${folderId}/permissions`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_, __, { folderId }) => [
        { type: 'Permission', id: folderId },
      ],
    }),
  }),
});

export const {
  useGetFolderQuery,
  useCreateFolderMutation,
  useUpdateFolderMutation,
  useDeleteFolderMutation,
  useGetFolderPermissionsQuery,
  useAddFolderPermissionMutation,
} = foldersApi;
