import { Navigate, useLocation } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { selectIsAuthenticated } from '@/features/auth/authSlice';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * Protects routes from unauthenticated access.
 * Redirects to /login if no access token in Redux state (§10.2).
 * Preserves the intended destination for redirect after login.
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}
