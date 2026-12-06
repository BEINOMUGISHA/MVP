'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Button } from '@/components/ui/button';

/**
 * The renewal notice.
 *
 * When a subscription lapses, the agency keeps everything it has — every
 * listing, every lease, every landlord record stays exactly where it is and
 * stays readable. What stops is the adding.
 *
 * This notice says that plainly, because an agency that cannot work needs to
 * know its data is safe, and needs to know whether the problem is a payment
 * that did not arrive, a trial that has run out, or a cancellation.
 */
export function RenewalNotice({
  agencyId,
  reason,
  message,
  gracePeriodEndsAt,
  canRenew = true,
}: {
  agencyId: string;
  /** Why the agency cannot write. */
  reason?: string;
  /** The sentence to show. */
  message: string;
  /** When the grace period runs out. */
  gracePeriodEndsAt?: number;
  /** Whether a renewal can be started at all. */
  canRenew?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const renew = async () => {
    setBusy(true);
    setError(null);

    try {
      const response = await fetch('/api/subscription/renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agencyId }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The renewal could not be started.');
        return;
      }

      router.refresh();
    } catch {
      setError('The renewal could not be started. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const urgent = reason === 'payment-due' || reason === 'grace-period';

  return (
    <div
      role="status"
      className={[
        'flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between',
        urgent ? 'border-gold-500/40 bg-gold-500/10' : 'border-ink-200/80 bg-ink-50',
      ].join(' ')}
    >
      <div className="flex gap-3">
        <span
          className={[
            'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl',
            urgent ? 'bg-gold-500/20 text-gold-700' : 'bg-ink-200/60 text-ink-600',
          ].join(' ')}
        >
          <AlertTriangle className="size-[18px]" aria-hidden />
        </span>

        <div className="flex flex-col gap-1">
          <p className="font-display text-[15px] font-bold text-ink-900">
            {urgent ? 'Your agency is read-only' : 'Your agency cannot add anything right now'}
          </p>
          <p className="max-w-xl text-[13px] leading-relaxed text-ink-600">{message}</p>
          <p className="text-[13px] text-ink-500">
            Everything you have is safe and still readable — renew to carry on where you left off.
            {gracePeriodEndsAt
              ? ` Your grace period runs until ${new Date(gracePeriodEndsAt).toLocaleDateString('en-UG')}.`
              : ''}
          </p>
          {error ? <p className="text-[13px] font-medium text-danger">{error}</p> : null}
        </div>
      </div>

      {canRenew ? (
        <Button onClick={renew} loading={busy} loadingText="Starting renewal…" className="shrink-0">
          <RefreshCw className="size-4" aria-hidden />
          Renew now
        </Button>
      ) : null}
    </div>
  );
}
