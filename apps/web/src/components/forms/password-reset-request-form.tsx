'use client';

import * as React from 'react';

import { TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';

export function PasswordResetRequestForm() {
  const [identifier, setIdentifier] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/password-reset/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) throw new Error(payload.error ?? 'We could not send a reset link.');
      setSent(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We could not send a reset link.');
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">
        If an account matches those details, a password reset link has been sent to its email
        address.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="flex flex-col gap-4">
        <TextField
          id="reset-identifier"
          label="Email address or phone number"
          required
          autoComplete="username"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          placeholder="you@example.com"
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
          loadingText="Sending link"
        >
          Send reset link
        </Button>
      </div>
    </form>
  );
}
