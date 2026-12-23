/**
 * First-run / sign-in experience (IOU-STARTUP-002, DEF-005).
 *
 * A genuinely fresh install must never drop the user into a protected
 * accounting module. Until a session exists this view is the only thing the
 * shell renders.
 */

import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, LogIn, ShieldCheck, Mail } from 'lucide-react';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { AuthSession } from '@/services/auth/session';
import { UserRole } from '@/types';
import { APP_TAGLINE, APP_VERSION_LABEL } from '@/config/appIdentity';

interface SignInViewProps {
  onAuthenticated: (session: AuthSession) => void;
  /** Message shown when a previous session expired or was rejected. */
  initialError?: string | null;
  /** Whether the local backend has reported ready. */
  backendReady?: boolean;
}

const DEMO_PASSWORD = 'DemoUser#2026';

export function SignInView({ onAuthenticated, initialError, backendReady = true }: SignInViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter your email address and password.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const result = await apiClient.login(trimmedEmail, password);
      const session: AuthSession = {
        accessToken: result.accessToken,
        user: {
          ...result.user,
          role: result.user.role as UserRole,
        },
        obtainedAt: Date.now(),
      };
      onAuthenticated(session);
    } catch (err: any) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setError('Invalid email or password.');
        } else if (err.status === 503 || err.status === 502) {
          setError('Local services are still starting. Wait a moment and try again.');
        } else {
          setError(err.message || 'Sign-in failed.');
        }
      } else {
        setError(err?.message || 'Unable to reach local services. Check that the application backend is running.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const fillDemoAccount = () => {
    setEmail('super@innowit.ke');
    setPassword(DEMO_PASSWORD);
    setError(null);
  };

  return (
    <div className="flex min-h-screen w-full bg-[#F0F4F8] text-[#0F172A]">
      {/* Brand panel */}
      <div className="hidden lg:flex w-[46%] flex-col justify-between bg-[#1B2436] p-10 text-slate-200">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded bg-[#E03616] flex items-center justify-center font-bold text-white text-sm">
            IN
          </div>
          <div className="flex flex-col">
            <span className="font-semibold tracking-tight text-white text-base leading-none">
              Innowit <span className="text-[#E03616]">One</span>
            </span>
            <span className="text-[10px] text-slate-400 font-mono tracking-wider mt-1 uppercase">
              {APP_TAGLINE}
            </span>
          </div>
        </div>

        <div className="space-y-6">
          <h1 className="text-3xl font-semibold leading-tight text-white">
            Welcome to your
            <br />
            business suite.
          </h1>
          <p className="max-w-sm text-sm leading-relaxed text-slate-400">
            Sign in to reach accounting, ERP operations, CRM, tax compliance and
            business intelligence. All data stays on this machine.
          </p>
          <ul className="space-y-3 text-xs text-slate-300">
            {[
              'Local PostgreSQL + backend start automatically',
              'Role-based access to every module',
              'Offline-first: no cloud account required',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <ShieldCheck size={14} className="text-[#E03616] shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="text-[10px] font-mono text-slate-500">
          {APP_VERSION_LABEL} · Kenya · Local deployment
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden flex items-center gap-2.5">
            <div className="h-8 w-8 rounded bg-[#E03616] flex items-center justify-center font-bold text-white text-xs">
              IN
            </div>
            <span className="font-semibold text-[13px]">
              Innowit <span className="text-[#E03616]">One</span>
            </span>
          </div>

          <h2 className="text-xl font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1 text-xs text-[#54657E]">
            Use your Innowit One account to continue.
          </p>

          {!backendReady && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin" />
              <span>Local services are still starting. You can sign in once they are ready.</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
            >
              <AlertCircle size={14} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="signin-email" className="mb-1.5 block text-[11px] font-semibold text-[#334155]">
                Email address
              </label>
              <div className="relative">
                <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  id="signin-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.co.ke"
                  className="w-full rounded-lg border border-[#D8E2EC] bg-white py-2.5 pl-9 pr-3 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-[#E03616] focus:outline-none focus:ring-2 focus:ring-[#E03616]/15"
                  required
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div>
              <label htmlFor="signin-password" className="mb-1.5 block text-[11px] font-semibold text-[#334155]">
                Password
              </label>
              <div className="relative">
                <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  className="w-full rounded-lg border border-[#D8E2EC] bg-white py-2.5 pl-9 pr-10 text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-[#E03616] focus:outline-none focus:ring-2 focus:ring-[#E03616]/15"
                  required
                  disabled={isSubmitting}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#94A3B8] hover:text-[#334155]"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1B2436] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#243048] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Signing in…
                </>
              ) : (
                <>
                  <LogIn size={15} /> Sign in
                </>
              )}
            </button>
          </form>

          <div className="mt-6 rounded-lg border border-[#D8E2EC] bg-white/70 p-3 text-[11px] text-[#54657E]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#334155]">Seeded demo account</span>
              <button
                type="button"
                onClick={fillDemoAccount}
                className="rounded border border-[#D8E2EC] px-2 py-1 text-[10px] font-semibold text-[#1B2436] hover:bg-[#E8EEF5]"
              >
                Fill
              </button>
            </div>
            <div className="mt-1.5 font-mono text-[10px] leading-relaxed">
              super@innowit.ke · {DEMO_PASSWORD}
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-[#64748B]">
              Demo accounts exist only when the local seed has been applied. Change
              the password before using this build with real data.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
