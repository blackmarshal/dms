import { useEffect, useState } from 'react';
import { useRefreshMutation } from '@/api/authApi';
import { Shield } from 'lucide-react';

interface AuthInitializerProps {
  children: React.ReactNode;
}

/**
 * Silent Auth Initializer Component (§10.2).
 *
 * On application mount / page refresh, attempts to restore the user session
 * by invoking POST /auth/refresh via the httpOnly refresh token cookie.
 *
 * Displays a sleek splash screen during the initial silent refresh attempt.
 */
export function AuthInitializer({ children }: AuthInitializerProps) {
  const [refresh] = useRefreshMutation();
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function restoreSession() {
      try {
        await refresh().unwrap();
      } catch {
        // Ignored: If no valid refresh cookie exists, user remains unauthenticated
      } finally {
        if (isMounted) {
          setInitialized(true);
        }
      }
    }

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [refresh]);

  if (!initialized) {
    return (
      <div className="min-h-screen bg-surface-950 flex flex-col items-center justify-center p-4">
        <div className="relative flex flex-col items-center animate-fade-in">
          {/* Logo with glow */}
          <div className="w-16 h-16 rounded-2xl bg-primary-600/20 border border-primary-500/30 flex items-center justify-center glow-primary mb-6 animate-pulse">
            <Shield size={32} className="text-primary-400" />
          </div>
          <h2 className="text-xl font-bold text-surface-100 tracking-tight mb-2">
            Document Management System
          </h2>
          <p className="text-xs text-surface-500 font-mono">Restoring session...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
