'use client';

import { Eye, EyeOff, LogIn } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import {
  dashboardDestinationForRole,
  landingPathFor,
  type DashboardDestination,
} from '@webinfo-net/shared';

import { TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLocale } from '@/providers/locale-provider';
import { isReadyAppLocale } from '@webinfo-net/shared';

/**
 * The sign-in form.
 *
 * The form also says plainly that an account is not needed to look around.
 * A login wall on a public marketplace is a bad look, and the visitor should
 * understand why they are being asked to sign in here rather than on the
 * search results.
 */
export function LoginForm({ redirectTo }: { redirectTo?: string }) {
  const router = useRouter();
  const { setLocale } = useLocale();

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [mfaCode, setMfaCode] = React.useState('');
  const [mfaRequired, setMfaRequired] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);

  const [status, setStatus] = React.useState<'idle' | 'sending' | 'error'>('idle');
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    setError(null);

    try {
      const response = await fetch(mfaRequired ? '/api/auth/mfa/verify' : '/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mfaRequired ? { code: mfaCode } : { input: { email, password } }),
      });

      const payload = (await response.json()) as {
        error?: string;
        dashboard?: DashboardDestination | null;
        preferredLanguage?: unknown;
        user?: { role?: string };
        mfaRequired?: boolean;
        destination?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? 'We could not sign you in.');
      }

      if (!mfaRequired && payload.mfaRequired) {
        setMfaRequired(true);
        setStatus('idle');
        setPassword('');
        setError(null);
        return;
      }

      if (isReadyAppLocale(payload.preferredLanguage)) setLocale(payload.preferredLanguage);

      // The backend says where this account belongs. A requested path is
      // honoured only when it lies inside that account's own dashboard, so a
      // deep link can never send somebody into an area that is not theirs.
      router.push(
        payload.dashboard
          ? landingPathFor(payload.dashboard, redirectTo)
          : dashboardDestinationForRole(payload.user?.role),
      );
      router.refresh();
    } catch (caught) {
      setStatus('error');
      setError(caught instanceof Error ? caught.message : 'We could not sign you in.');
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="flex flex-col gap-4">
        {mfaRequired ? (
          <>
            <p className="text-sm text-ink-600">
              We sent an administrator sign-in code to your account email. Enter it to finish
              signing in.
            </p>
            <TextField
              id="login-mfa-code"
              label="Administrator sign-in code"
              type="text"
              required
              autoComplete="one-time-code"
              inputMode="numeric"
              value={mfaCode}
              onChange={(event) => setMfaCode(event.target.value)}
              placeholder="Enter your code"
            />
            <button
              type="button"
              onClick={() => {
                setMfaRequired(false);
                setMfaCode('');
                setError(null);
                setStatus('idle');
              }}
              className="self-start text-sm font-semibold text-emerald-700 underline-offset-2 hover:underline"
            >
              Start sign-in again
            </button>
          </>
        ) : (
          <>
            <TextField
              id="login-email"
              label="Email address"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="login-password" className="text-[13px] font-semibold text-ink-800">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="rounded text-[12px] font-semibold text-emerald-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
                >
                  Forgotten your password?
                </Link>
              </div>

              <div className="relative">
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Your password"
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                </button>
              </div>
            </div>
          </>
        )}

        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-danger/10 px-3 py-2 text-[13px] font-medium text-danger"
          >
            {error}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="action"
          size="lg"
          loading={status === 'sending'}
          loadingText={mfaRequired ? 'Verifying code' : 'Signing in'}
        >
          <LogIn aria-hidden />
          {mfaRequired ? 'Verify code' : 'Sign in'}
        </Button>
      </div>
    </form>
  );
}
