import {
  createApi,
  fetchBaseQuery,
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import { Mutex } from 'async-mutex';
import { RootState } from '@/app/store';
import { setCredentials, logout } from '@/features/auth/authSlice';

// ─── Mutex (§10.3) ─────────────────────────────────────────────────────────
// Prevents multiple simultaneous refresh requests when multiple requests hit 401 at once.
const refreshMutex = new Mutex();

// ─── Base Query ───────────────────────────────────────────────────────────────
const rawBaseQuery = fetchBaseQuery({
  baseUrl: '/',
  credentials: 'include', // Required to send httpOnly refresh cookie
  prepareHeaders: (headers, { getState }) => {
    // Read access token from Redux state (in-memory ONLY — never localStorage)
    const token = (getState() as RootState).auth.accessToken;
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

// ─── Base Query with Reauth Mutex (§10.3) ─────────────────────────────────────
const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  // Wait for any ongoing refresh to complete before making the request
  await refreshMutex.waitForUnlock();

  let result = await rawBaseQuery(args, api, extraOptions);

  if (result.error && result.error.status === 401) {
    // If the refresh mutex is already locked, another request is handling refresh
    if (refreshMutex.isLocked()) {
      // Wait for it to finish and retry with the new token
      await refreshMutex.waitForUnlock();
      result = await rawBaseQuery(args, api, extraOptions);
    } else {
      // Acquire lock and attempt token refresh
      const release = await refreshMutex.acquire();

      try {
        const refreshResult = await rawBaseQuery(
          { url: '/auth/refresh', method: 'POST' },
          api,
          extraOptions
        );

        if (refreshResult.data) {
          // Refresh succeeded — update store and retry original request
          const data = refreshResult.data as {
            accessToken: string;
            user: Parameters<typeof setCredentials>[0]['user'];
          };
          api.dispatch(setCredentials({ accessToken: data.accessToken, user: data.user }));
          result = await rawBaseQuery(args, api, extraOptions);
        } else {
          // Refresh failed — force logout
          api.dispatch(logout());
          // Redirect to login
          window.location.href = '/login';
        }
      } finally {
        release();
      }
    }
  }

  return result;
};

// ─── Base API ─────────────────────────────────────────────────────────────────
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: [
    'User',
    'Folder',
    'Document',
    'DocumentVersion',
    'Permission',
    'Activity',
    'Storage',
    'QueueHealth',
  ],
  endpoints: () => ({}),
});
