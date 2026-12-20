import { baseApi } from './baseApi';
import type { Document } from './documentsApi';

export interface SearchResult {
  id: string;
  name: string;
  folderId: string;
  status: string;
  createdAt: string;
}

export interface SearchResponse {
  items: SearchResult[];
  nextCursor: string | null;
  hasNextPage: boolean;
  total: number;
}

export const searchApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    search: builder.query<
      SearchResponse,
      {
        q?: string;
        folderId?: string;
        mimeType?: string;
        ownerId?: string;
        from?: string;
        to?: string;
        cursor?: string;
        limit?: number;
      }
    >({
      query: (params) => ({ url: '/search', params }),
      providesTags: ['Document'],
    }),
  }),
});

export const { useSearchQuery } = searchApi;
