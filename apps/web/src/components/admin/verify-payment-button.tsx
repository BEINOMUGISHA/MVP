'use client';

import { ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

/**
 * Confirm a payment.
 *
 * The confirmation carries the provider's own reference and the digest of the
 * callback that carried it. The digest is what makes the callback safe to
 * receive twice: the same callback arriving again settles nothing new.
 *
 * An operator who confirms a payment they cannot prove is putting their name
 * on it, so the form asks for both and says so.
 */
export function VerifyPaymentButton({
  provider,
  providerReference,
}: {
  provider: string;
  providerReference: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const verify = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch('/api/admin/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify-payment',
          payment: {
            provider,
            providerReference,
            digest: String(form.get('digest') ?? ''),
            signatureValid: form.get('signatureValid') === 'on',
          },
        }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The payment could not be confirmed.');
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setError('The payment could not be confirmed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <ShieldCheck className="size-4" aria-hidden />
        Confirm
      </Button>
    );
  }

  return (
    <form onSubmit={verify} className="flex flex-col gap-2">
      <Field label="Callback digest" htmlFor={`digest-${providerReference}`} required>
        <Input
          id={`digest-${providerReference}`}
          name="digest"
          required
          minLength={8}
          placeholder="sha256 of the callback body"
        />
      </Field>

      <label className="flex items-center gap-2 text-[13px] font-medium text-ink-700">
        <input type="checkbox" name="signatureValid" defaultChecked />
        The provider’s signature checked out
      </label>

      {error ? <p className="text-[13px] font-medium text-danger">{error}</p> : null}

      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={busy} loadingText="Confirming…">
          Confirm payment
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
