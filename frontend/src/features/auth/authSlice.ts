import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '@/app/store';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
  status: 'ACTIVE' | 'INVITED' | 'DISABLED';
}

interface AuthState {
  // Access token stored IN-MEMORY ONLY — NEVER in localStorage or sessionStorage (§2, §10.3)
  accessToken: string | null;
  user: AuthUser | null;
}

const initialState: AuthState = {
  accessToken: null,
  user: null,
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    /**
     * Set credentials after successful login or token refresh.
     * Token is only stored in Redux memory — not persisted anywhere.
     */
    setCredentials: (
      state,
      action: PayloadAction<{ accessToken: string; user: AuthUser }>
    ) => {
      state.accessToken = action.payload.accessToken;
      state.user = action.payload.user;
    },

    /**
     * Clear credentials on logout.
     * The httpOnly refresh cookie is cleared server-side via POST /auth/logout.
     */
    logout: (state) => {
      state.accessToken = null;
      state.user = null;
    },
  },
});

export const { setCredentials, logout } = authSlice.actions;

// Selectors
export const selectCurrentUser = (state: RootState) => state.auth.user;
export const selectAccessToken = (state: RootState) => state.auth.accessToken;
export const selectIsAuthenticated = (state: RootState) =>
  state.auth.accessToken !== null;
export const selectIsAdmin = (state: RootState) =>
  state.auth.user?.role === 'ADMIN';
export const selectIsManagerOrAdmin = (state: RootState) =>
  state.auth.user?.role === 'ADMIN' || state.auth.user?.role === 'MANAGER';

export default authSlice.reducer;
