'use client';

import { useState } from 'react';

import { formatCount } from '@/lib/dashboard';
import type { RentInvoiceRecord } from '@/lib/data/types';

export function RentPaymentForm({ invoices }: { invoices: RentInvoiceRecord[] }) {
  const payable = invoices.filter(
    (invoice) => invoice.status !== 'paid' && invoice.status !== 'void',
  );
  const [invoiceId, setInvoiceId] = useState(payable[0]?.id ?? '');
  const [provider, setProvider] = useState('mtn-momo');
  const [method, setMethod] = useState<'mobile-money' | 'bank-transfer' | 'card'>('mobile-money');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const selected = payable.find((invoice) => invoice.id === invoiceId);

  async function startPayment() {
    if (!selected) {
      setMessage('Choose an unpaid invoice.');
      return;
    }

    setBusy(true);
    setMessage(null);

    try {
      const response = await fetch('/api/payments/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'rent',
          provider,
          method,
          currency: 'UGX',
          relatedId: selected.id,
        }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        payment?: { reference: string; instruction?: { message?: string; url?: string } };
      };
      if (!response.ok || !body.payment)
        throw new Error(body.error ?? 'The payment could not be started.');

      setReference(body.payment.reference);
      setMessage(
        body.payment.instruction?.message ??
          (body.payment.instruction?.url
            ? 'Follow the secure checkout to complete the payment.'
            : 'Payment started. Waiting for provider confirmation.'),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The payment could not be started.');
    } finally {
      setBusy(false);
    }
  }

  async function checkPayment() {
    if (!reference) return;
    setBusy(true);
    setMessage(null);

    try {
      const response = await fetch(
        `/api/payments/status?reference=${encodeURIComponent(reference)}`,
      );
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        status?: { status?: string };
      };
      if (!response.ok) throw new Error(body.error ?? 'The payment status could not be checked.');

      const status = body.status?.status;
      if (status === 'succeeded') {
        setMessage('Payment confirmed. The invoice balance has been updated.');
        window.location.reload();
      } else if (status === 'failed' || status === 'cancelled') {
        setMessage('The payment was not completed.');
      } else {
        setMessage('Waiting for the provider to confirm the payment.');
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'The payment status could not be checked.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (payable.length === 0) {
    return <p className="text-[13px] text-ink-500">There are no unpaid invoices to pay.</p>;
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-ink-700">
        Invoice
        <select
          value={invoiceId}
          onChange={(event) => {
            setInvoiceId(event.target.value);
            setReference('');
            setMessage(null);
          }}
          className="h-10 rounded-lg border border-ink-200 bg-white px-3 text-[13px]"
        >
          {payable.map((invoice) => (
            <option key={invoice.id} value={invoice.id}>
              {invoice.invoiceNumber} · {formatCount(invoice.balance)} UGX
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-ink-700">
        Payment method
        <select
          value={method}
          onChange={(event) => {
            const next = event.target.value as 'mobile-money' | 'bank-transfer' | 'card';
            setMethod(next);
            setProvider(next === 'mobile-money' ? 'mtn-momo' : next === 'card' ? 'card' : 'bank');
            setReference('');
            setMessage(null);
          }}
          className="h-10 rounded-lg border border-ink-200 bg-white px-3 text-[13px]"
        >
          <option value="mobile-money">Mobile money</option>
          <option value="bank-transfer">Bank transfer</option>
          <option value="card">Card</option>
        </select>
      </label>

      {method === 'mobile-money' ? (
        <label className="flex flex-col gap-1.5 text-[12px] font-semibold text-ink-700">
          Mobile-money provider
          <select
            value={provider}
            onChange={(event) => setProvider(event.target.value)}
            className="h-10 rounded-lg border border-ink-200 bg-white px-3 text-[13px]"
          >
            <option value="mtn-momo">MTN Mobile Money</option>
            <option value="airtel-money">Airtel Money</option>
          </select>
        </label>
      ) : null}

      <div className="flex items-end gap-2 md:col-span-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void (reference ? checkPayment() : startPayment())}
          className="h-10 rounded-lg bg-emerald-800 px-4 text-[13px] font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Working…' : reference ? 'Check payment' : 'Start payment'}
        </button>
        {reference ? (
          <button
            type="button"
            onClick={() => {
              setReference('');
              setMessage(null);
            }}
            className="h-10 rounded-lg border border-ink-200 px-4 text-[13px] font-semibold text-ink-700"
          >
            New payment
          </button>
        ) : null}
      </div>

      {message ? (
        <p className="rounded-lg border border-ink-200 bg-ink-50 px-3 py-2 text-[12px] text-ink-600 md:col-span-2">
          {message}
        </p>
      ) : null}
    </div>
  );
}
