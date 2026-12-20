'use client';

import { BadgeCheck, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface VerificationResult {
  valid: boolean;
  receiptNumber?: string;
  reference?: string;
  purpose?: string;
  provider?: string;
  amount?: number;
  currency?: string;
  paidAt?: number;
  status?: string;
}

/** QR deep links and manual receipt lookups share this administrator-only verifier. */
export function ReceiptVerifier({ initialReceiptNumber = '' }: { initialReceiptNumber?: string }) {
  const [receiptNumber, setReceiptNumber] = React.useState(initialReceiptNumber);
  const [result, setResult] = React.useState<VerificationResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const verify = React.useCallback(async (value: string) => {
    const code = value.trim();
    if (!code) {
      setError('Enter a receipt number to check.');
      setResult(null);
      return;
    }

    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(
        `/api/admin/payments/verify-receipt?receiptNumber=${encodeURIComponent(code)}`,
        { cache: 'no-store' },
      );
      const body = (await response.json()) as VerificationResult & { error?: string };
      if (!response.ok)
        throw new Error(body.error || 'Receipt verification could not be completed.');
      setResult(body);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'Receipt verification could not be completed.',
      );
    } finally {
      setBusy(false);
    }
  }, []);

  React.useEffect(() => {
    if (!initialReceiptNumber) return;
    const frame = window.requestAnimationFrame(() => void verify(initialReceiptNumber));
    return () => window.cancelAnimationFrame(frame);
  }, [initialReceiptNumber, verify]);

  return (
    <section className="rounded-2xl border border-sky-200 bg-gradient-to-br from-white to-sky-50/70 p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-800 text-white">
          <ShieldCheck className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold text-ink-900">Verify a payment receipt</h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-600">
            Scan a receipt QR while signed in as an administrator, or enter its receipt number
            below. The check compares it with the confirmed payment record.
          </p>
        </div>
      </div>

      <form
        className="mt-5 flex flex-col gap-3 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void verify(receiptNumber);
        }}
      >
        <Input
          aria-label="Receipt number"
          autoCapitalize="characters"
          autoComplete="off"
          className="font-mono uppercase"
          onChange={(event) => setReceiptNumber(event.target.value)}
          placeholder="RCP-YYYYMMDD-XXXXXX"
          value={receiptNumber}
        />
        <Button className="shrink-0" disabled={busy} type="submit">
          <Search className="size-4" aria-hidden />
          {busy ? 'Checking…' : 'Verify receipt'}
        </Button>
      </form>

      {error ? (
        <div
          className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
          role="alert"
        >
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{error}</p>
        </div>
      ) : null}

      {result ? (
        result.valid ? (
          <div
            className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4"
            role="status"
          >
            <div className="flex items-center gap-2 font-bold text-emerald-900">
              <BadgeCheck className="size-5" aria-hidden /> Receipt verified against a settled
              payment
            </div>
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <ResultLine label="Receipt number" value={result.receiptNumber} mono />
              <ResultLine label="Payment reference" value={result.reference} mono />
              <ResultLine
                label="Amount"
                value={
                  result.amount === undefined
                    ? undefined
                    : new Intl.NumberFormat('en-UG', {
                        style: 'currency',
                        currency: result.currency || 'UGX',
                      }).format(result.amount)
                }
              />
              <ResultLine label="Purpose" value={result.purpose} />
              <ResultLine label="Provider" value={result.provider} />
              <ResultLine label="Payment status" value={result.status} />
              <ResultLine
                label="Paid on"
                value={result.paidAt ? new Date(result.paidAt).toLocaleString('en-UG') : undefined}
              />
            </dl>
          </div>
        ) : (
          <div
            className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            role="alert"
          >
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              No matching provider-confirmed receipt was found. Check the receipt number with the
              payer.
            </p>
          </div>
        )
      ) : null}
    </section>
  );
}

function ResultLine({
  label,
  value,
  mono = false,
}: {
  label: string;
  value?: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-ink-500">{label}</dt>
      <dd
        className={
          mono
            ? 'mt-0.5 break-all font-mono font-semibold text-ink-900'
            : 'mt-0.5 break-words font-semibold text-ink-900'
        }
      >
        {value || '—'}
      </dd>
    </div>
  );
}
