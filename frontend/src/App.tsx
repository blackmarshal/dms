import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Provider } from 'react-redux';
import { store } from '@/app/store';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { AdminRoute } from '@/routes/AdminRoute';
import { AppShell } from '@/components/Layout/AppShell';

// Auth pages
import { LoginPage } from '@/features/auth/LoginPage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { AcceptInvitePage } from '@/features/auth/AcceptInvitePage';

// App pages
import { FolderBrowser } from '@/features/folders/FolderBrowser';
import { SearchPage } from '@/features/search/SearchPage';

// Admin pages
import { AdminLayout } from '@/features/admin/AdminLayout';
import { UsersPage } from '@/features/admin/UsersPage';
import { StoragePage } from '@/features/admin/StoragePage';
import { ActivityLogPage } from '@/features/admin/ActivityLogPage';
import { QueueHealthPage } from '@/features/admin/QueueHealthPage';
import { DocumentsAdminPage } from '@/features/admin/DocumentsAdminPage';

import { AuthInitializer } from '@/features/auth/AuthInitializer';

export function App() {
  return (
    <Provider store={store}>
      <AuthInitializer>
        <BrowserRouter>
          <Routes>
          {/* ─── Public Routes ──────────────────────────────────────────── */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />

          {/* ─── Protected App Routes ────────────────────────────────────── */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell>
                  <Navigate to="/browse" replace />
                </AppShell>
              </ProtectedRoute>
            }
          />

          <Route
            path="/browse"
            element={
              <ProtectedRoute>
                <AppShell>
                  <FolderBrowser />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/browse/:folderId"
            element={
              <ProtectedRoute>
                <AppShell>
                  <FolderBrowser />
                </AppShell>
              </ProtectedRoute>
            }
          />

          <Route
            path="/search"
            element={
              <ProtectedRoute>
                <AppShell>
                  <SearchPage />
                </AppShell>
              </ProtectedRoute>
            }
          />

          {/* ─── Admin Routes ─────────────────────────────────────────────── */}
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AppShell>
                  <AdminLayout />
                </AppShell>
              </AdminRoute>
            }
          >
            <Route index element={<Navigate to="/admin/users" replace />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="documents" element={<DocumentsAdminPage />} />
            <Route path="storage" element={<StoragePage />} />
            <Route path="activity" element={<ActivityLogPage />} />
            <Route path="queues" element={<QueueHealthPage />} />
          </Route>

          {/* ─── Catch all ───────────────────────────────────────────────── */}
          <Route path="*" element={<Navigate to="/browse" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthInitializer>
  </Provider>
);
}
