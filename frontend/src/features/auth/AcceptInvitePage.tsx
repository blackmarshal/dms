import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Shield, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAcceptInviteMutation } from '@/api/authApi';
import { Button } from '@/components/ui/Button';

export function AcceptInvitePage() {
  const [acceptInvite, { isLoading }] = useAcceptInviteMutation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await acceptInvite({ token, name, password }).unwrap();
      navigate('/browse', { replace: true });
    } catch (err: unknown) {
      const e = err as { data?: { error?: string } };
      setError(e.data?.error ?? 'Invalid or expired invitation link');
    }
  };

  return (
    <div className="min-h-screen bg-surface-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md animate-slide-up">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary-600/20 border border-primary-500/30 mb-4 glow-primary">
            <Shield size={28} className="text-primary-400" />
          </div>
          <h1 className="text-2xl font-bold text-surface-100">Accept invitation</h1>
          <p className="text-surface-500 mt-2 text-sm">
            Set your name and password to get started
          </p>
        </div>

        <div className="glass-card p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="flex items-start gap-3 p-4 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                {error}
              </div>
            )}
            <div>
              <label
                htmlFor="invite-name"
                className="block text-sm font-medium text-surface-300 mb-1.5"
              >
                Your full name
              </label>
              <input
                id="invite-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-base"
                placeholder="Jane Smith"
                required
                minLength={2}
              />
            </div>
            <div>
              <label
                htmlFor="invite-password"
                className="block text-sm font-medium text-surface-300 mb-1.5"
              >
                Choose a password
              </label>
              <div className="relative">
                <input
                  id="invite-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-base pr-10"
                  placeholder="Min 8 chars, 1 uppercase, 1 number, 1 symbol"
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-500 hover:text-surface-300"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-surface-500">
                Must have 8+ chars, one uppercase, one number, one special character
              </p>
            </div>
            <Button type="submit" className="w-full" loading={isLoading}>
              Create account
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
