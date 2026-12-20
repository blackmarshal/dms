import { baseApi } from './baseApi';
import type { AuthUser } from '@/features/auth/authSlice';

export interface StorageUsage {
  totalBytes: number;
  perUser: Array<{
    user?: { id: string; name: string; email: string };
    totalBytes: number;
    fileCount: number;
  }>;
  perFolder: Array<{
    id: string;
    name: string;
    path: string;
    totalBytes: number;
    fileCount: number;
  }>;
  generatedAt: string;
}

export interface QueueCount {
  name: string;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
}

export interface DocumentOverview {
  recentlyUploaded: object[];
  quarantined: object[];
  failed: object[];
}

export const adminApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // User Management
    listUsers: builder.query<AuthUser[], void>({
      query: () => '/admin/users',
      providesTags: ['User'],
    }),

    inviteUser: builder.mutation<
      AuthUser,
      { email: string; name: string; role: string }
    >({
      query: (body) => ({ url: '/admin/users/invite', method: 'POST', body }),
      invalidatesTags: ['User'],
    }),

    updateUser: builder.mutation<
      AuthUser,
      { id: string; role?: string; name?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/users/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['User'],
    }),

    disableUser: builder.mutation<{ message: string }, string>({
      query: (id) => ({ url: `/admin/users/${id}/disable`, method: 'PATCH' }),
      invalidatesTags: ['User'],
    }),

    // Storage Usage
    getStorageUsage: builder.query<StorageUsage, void>({
      query: () => '/admin/storage-usage',
      providesTags: ['Storage'],
    }),

    // Document Overview
    getDocumentOverview: builder.query<DocumentOverview, void>({
      query: () => '/admin/documents',
      providesTags: ['Document'],
    }),

    // Activity Log
    getActivityLog: builder.query<
      {
        items: object[];
        nextCursor: string | null;
        hasNextPage: boolean;
      },
      {
        actorId?: string;
        action?: string;
        targetType?: string;
        from?: string;
        to?: string;
        cursor?: string;
        limit?: number;
      }
    >({
      query: (params) => ({ url: '/admin/activity', params }),
      providesTags: ['Activity'],
    }),

    // Queue Health — auto-refreshed every 10 seconds in UI (§9)
    getQueueHealth: builder.query<QueueCount[], void>({
      query: () => '/admin/queue-health',
      providesTags: ['QueueHealth'],
    }),
  }),
});

export const {
  useListUsersQuery,
  useInviteUserMutation,
  useUpdateUserMutation,
  useDisableUserMutation,
  useGetStorageUsageQuery,
  useGetDocumentOverviewQuery,
  useGetActivityLogQuery,
  useGetQueueHealthQuery,
} = adminApi;
