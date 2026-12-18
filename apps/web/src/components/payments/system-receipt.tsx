'use client';

import { Printer, ShieldCheck } from 'lucide-react';

import { Button } from '@/components/ui/button';

export interface SystemReceiptData {
  receiptNumber: string;
  reference: string;
  purpose: string;
  provider: string;
  amount: number;
  currency: string;
  payerName?: string;
  payerPhone?: string;
  paidAt: number;
  issuedAt?: number;
}

/** A provider-confirmed system receipt with a clean print layout. */
export function SystemReceipt({
  receipt,
  itemLabel,
  sandbox = false,
}: {
  receipt: SystemReceiptData;
  itemLabel?: string;
  sandbox?: boolean;
}) {
  return (
    <section className="system-receipt rounded-xl border border-emerald-200 bg-white p-5 text-ink-900">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-800">
            <ShieldCheck className="size-3.5" aria-hidden />
            {sandbox ? 'Sandbox test receipt' : 'Official payment receipt'}
          </p>
          <h2 className="mt-1 font-display text-h5 font-bold">WEB INFO-NET</h2>
        </div>
        <Button
          className="receipt-no-print"
          size="sm"
          variant="outline"
          onClick={() => window.print()}
        >
          <Printer aria-hidden />
          Print receipt
        </Button>
      </div>
      <p className="mt-5 font-mono text-lg font-bold tracking-wide">{receipt.receiptNumber}</p>
      <dl className="mt-4 grid gap-x-5 gap-y-3 text-[13px] sm:grid-cols-2">
        {itemLabel ? <ReceiptLine label="For" value={itemLabel} /> : null}
        <ReceiptLine
          label={sandbox ? 'Test amount' : 'Amount paid'}
          value={`${receipt.amount.toLocaleString('en-UG')} ${receipt.currency}`}
        />
        <ReceiptLine label="Paid by" value={receipt.payerName || 'Customer'} />
        {receipt.payerPhone ? (
          <ReceiptLine label="Mobile money number" value={receipt.payerPhone} />
        ) : null}
        <ReceiptLine label="Payment method" value={receipt.provider} />
        <ReceiptLine label="Payment reference" value={receipt.reference} mono />
        <ReceiptLine
          label="Date paid"
          value={new Intl.DateTimeFormat('en-UG', {
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(new Date(receipt.paidAt))}
        />
      </dl>
      <p className="receipt-no-print mt-4 border-t border-ink-100 pt-3 text-[11px] text-ink-500">
        {sandbox
          ? 'This test receipt was issued by WEB INFO-NET in sandbox mode. No real money was charged.'
          : 'This receipt was issued by WEB INFO-NET after payment confirmation from the provider.'}
      </p>
    </section>
  );
}

function ReceiptLine({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-[11px] text-ink-500">{label}</dt>
      <dd className={mono ? 'break-all font-mono text-[12px] font-semibold' : 'font-semibold'}>
        {value}
      </dd>
    </div>
  );
}
