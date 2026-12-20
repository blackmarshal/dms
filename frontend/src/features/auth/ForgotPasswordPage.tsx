import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Shield, ArrowLeft, CheckCircle } from 'lucide-react';
import { useForgotPasswordMutation } from '@/api/authApi';
import { Button } from '@/components/ui/Button';

export function ForgotPasswordPage() {
  const [forgotPassword, { isLoading }] = useForgotPasswordMutation();
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    await forgotPassword({ email });
    setSubmitted(true); // Always show success (prevent user enumeration)
  };

  return (
    <div className="min-h-screen bg-surface-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md animate-slide-up">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary-600/20 border border-primary-500/30 mb-4">
            <Shield size={28} className="text-primary-400" />
          </div>
          <h1 className="text-2xl font-bold text-surface-100">
            Reset password
          </h1>
          <p className="text-surface-500 mt-2 text-sm">
            Enter your email and we'll send a reset link
          </p>
        </div>

        <div className="glass-card p-8">
          {submitted ? (
            <div className="text-center py-4">
              <CheckCircle size={40} className="text-emerald-400 mx-auto mb-4" />
              <h3 className="font-semibold text-surface-100 mb-2">Check your email</h3>
              <p className="text-sm text-surface-400">
                If that email exists in our system, a reset link has been sent.
              </p>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 mt-6 text-sm text-primary-400 hover:text-primary-300"
              >
                <ArrowLeft size={16} /> Back to login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="forgot-email"
                  className="block text-sm font-medium text-surface-300 mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-base"
                  placeholder="you@company.com"
                  required
                />
              </div>

              <Button type="submit" className="w-full" loading={isLoading}>
                Send reset link
              </Button>

              <Link
                to="/login"
                className="flex items-center justify-center gap-2 text-sm text-surface-500 hover:text-surface-300 transition-colors"
              >
                <ArrowLeft size={16} /> Back to login
              </Link>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
