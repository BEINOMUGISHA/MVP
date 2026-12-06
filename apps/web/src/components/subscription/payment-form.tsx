'use client';

import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

import type { SubscriptionInvoiceSummary } from '@/lib/data/subscription-repository';

/**
 * Record a payment.
 *
 * The agency says how it paid and gives the provider's reference. The payment
 * is recorded as pending and only settles the invoice once the provider's own
 * confirmation arrives — so this form never claims the money has moved.
 */
export function PaymentForm({
  agencyId,
  invoices,
}: {
  agencyId: string;
  invoices: SubscriptionInvoiceSummary[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const unpaid = invoices.filter((invoice) => invoice.status === 'issued');

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch('/api/subscription/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agencyId,
          invoiceId: form.get('invoiceId') || undefined,
          amount: Number(form.get('amount')),
          currency: form.get('currency') ?? 'UGX',
          provider: form.get('provider') ?? 'manual',
          providerReference: form.get('providerReference'),
          method: form.get('method'),
        }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The payment could not be recorded.');
        return;
      }

      event.currentTarget.reset();
      router.refresh();
    } catch {
      setError('The payment could not be recorded. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader eyebrow="Billing">
        <CardTitle>Record a payment</CardTitle>
        <p className="text-body-sm text-ink-500">
          Tell us how you paid and give the reference the provider gave you. We confirm it before it
          renews your plan.
        </p>
      </CardHeader>

      <CardContent>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          {unpaid.length > 0 ? (
            <Field label="Which invoice" htmlFor="invoiceId">
              <Select id="invoiceId" name="invoiceId" defaultValue="">
                <option value="">The oldest unpaid invoice</option>
                {unpaid.map((invoice) => (
                  <option key={invoice.id} value={invoice.id}>
                    {invoice.invoiceNumber} — {invoice.amount.toLocaleString('en-UG')}{' '}
                    {invoice.currency}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}

          <Field label="Amount" htmlFor="amount" required>
            <Input
              id="amount"
              name="amount"
              type="number"
              min={0}
              step={1}
              required
              placeholder="150000"
            />
          </Field>

          <Field label="Currency" htmlFor="currency">
            <Select id="currency" name="currency" defaultValue="UGX">
              <option value="UGX">UGX</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="KES">KES</option>
              <option value="TZS">TZS</option>
            </Select>
          </Field>

          <Field label="How did you pay" htmlFor="method">
            <Select id="method" name="method" defaultValue="mobile-money">
              <option value="mobile-money">Mobile money</option>
              <option value="bank-transfer">Bank transfer</option>
              <option value="card">Card</option>
              <option value="manual">Recorded by the platform</option>
            </Select>
          </Field>

          <Field label="Provider" htmlFor="provider">
            <Select id="provider" name="provider" defaultValue="mtn-momo">
              <option value="mtn-momo">MTN MoMo</option>
              <option value="airtel-money">Airtel Money</option>
              <option value="bank">Bank transfer</option>
              <option value="manual">Other</option>
            </Select>
          </Field>

          <Field label="Payment reference" htmlFor="providerReference" required>
            <Input
              id="providerReference"
              name="providerReference"
              required
              placeholder="MP260512.12345.A00001"
            />
          </Field>

          {error ? (
            <p role="alert" className="text-[13px] font-medium text-danger sm:col-span-2">
              {error}
            </p>
          ) : null}

          <div className="sm:col-span-2">
            <Button type="submit" loading={busy} loadingText="Recording…">
              Record payment
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
