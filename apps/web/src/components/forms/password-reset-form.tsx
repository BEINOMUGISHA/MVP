'use client';

import { useRouter } from 'next/navigation';
import * as React from 'react';

import { TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';

export function PasswordResetForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [complete, setComplete] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setSending(true);

    try {
      const response = await fetch('/api/auth/password-reset/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) throw new Error(payload.error ?? 'We could not reset your password.');
      setComplete(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We could not reset your password.');
    } finally {
      setSending(false);
    }
  }

  if (!token) {
    return (
      <p role="alert" className="rounded-lg bg-danger/10 p-4 text-sm text-danger">
        This reset link is missing or invalid. Request a new one to continue.
      </p>
    );
  }

  if (complete) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">
          Your password has been updated. Sign in with your new password.
        </p>
        <Button type="button" variant="action" onClick={() => router.push('/login')}>
          Go to sign in
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="flex flex-col gap-4">
        <TextField
          id="new-password"
          label="New password"
          type="password"
          required
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          hint="Use at least eight characters with upper- and lowercase letters and a number."
        />
        <TextField
          id="confirm-new-password"
          label="Confirm new password"
          type="password"
          required
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
        {error ? (
          <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-[13px] text-danger">
            {error}
          </p>
        ) : null}
        <Button
          type="submit"
          variant="action"
          size="lg"
          loading={sending}
          loadingText="Updating password"
        >
          Update password
        </Button>
      </div>
    </form>
  );
}
