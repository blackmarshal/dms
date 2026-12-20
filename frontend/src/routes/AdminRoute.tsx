import { Navigate } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { selectIsAuthenticated, selectIsAdmin } from '@/features/auth/authSlice';

interface AdminRouteProps {
  children: React.ReactNode;
}

/**
 * Protects admin routes from non-ADMIN users.
 * Redirects unauthenticated users to /login.
 * Redirects authenticated non-admins to / (§10.2).
 */
export function AdminRoute({ children }: AdminRouteProps) {
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const isAdmin = useAppSelector(selectIsAdmin);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
