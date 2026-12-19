'use client';

import { Printer, ShieldCheck } from 'lucide-react';
import * as React from 'react';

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

/** A provider-confirmed receipt with a unique admin-checkable code. */
export function SystemReceipt({
  receipt,
  itemLabel,
  sandbox = false,
}: {
  receipt: SystemReceiptData;
  itemLabel?: string;
  sandbox?: boolean;
}) {
  const [qrFailed, setQrFailed] = React.useState(false);
  const verifyUrl =
    typeof window === 'undefined'
      ? ''
      : `${window.location.origin}/admin/payments?verifyReceipt=${encodeURIComponent(receipt.receiptNumber)}`;
  const qrUrl = verifyUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=176x176&margin=4&data=${encodeURIComponent(verifyUrl)}`
    : '';

  return (
    <section className="system-receipt relative isolate overflow-hidden rounded-2xl border border-sky-200 bg-white text-slate-900 shadow-xl shadow-sky-950/10">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-4 top-24 z-0 rotate-[-24deg] select-none text-[4rem] font-black tracking-[0.14em] text-blue-700/[0.045] sm:text-[5.5rem]"
      >
        WEB INFO-NET
      </div>
      <header className="relative z-10 flex items-start justify-between gap-4 bg-gradient-to-br from-[#073b78] via-[#0755a4] to-[#1686d9] px-5 py-6 text-white sm:px-7">
        <div>
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-sky-100">
            <ShieldCheck className="size-3.5" aria-hidden />
            {sandbox ? 'Sandbox test receipt' : 'Payment confirmed'}
          </p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight">WEB INFO-NET</h2>
          <p className="mt-1 text-xs text-blue-100">Official payment receipt</p>
        </div>
        <Button
          className="receipt-no-print shrink-0 border-white/40 bg-white/10 text-white hover:bg-white/20"
          size="sm"
          variant="outline"
          onClick={() => window.print()}
        >
          <Printer aria-hidden /> Print
        </Button>
      </header>

      <div className="relative z-10 grid gap-6 p-5 sm:p-7 md:grid-cols-[1fr_176px]">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
            Receipt number
          </p>
          <p className="mt-1 break-all font-mono text-xl font-extrabold tracking-wide text-blue-900">
            {receipt.receiptNumber}
          </p>
          <div className="mt-5 rounded-xl border border-sky-100 bg-sky-50/70 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
              {sandbox ? 'Test amount' : 'Total paid'}
            </p>
            <p className="mt-1 text-3xl font-black tracking-tight text-slate-900">
              <span className="mr-2 text-base font-bold text-blue-700">{receipt.currency}</span>
              {receipt.amount.toLocaleString('en-UG')}
            </p>
          </div>
          <dl className="mt-5 grid gap-x-5 gap-y-4 text-[13px] sm:grid-cols-2">
            <ReceiptLine label="Paid by" value={receipt.payerName || 'Customer'} />
            {receipt.payerPhone ? (
              <ReceiptLine label="Mobile money number" value={receipt.payerPhone} />
            ) : null}
            <ReceiptLine label="Payment method" value={receipt.provider} />
            <ReceiptLine label="Payment purpose" value={itemLabel || receipt.purpose} />
            <ReceiptLine label="Date paid" value={formatDate(receipt.paidAt)} />
            <ReceiptLine label="Issued on" value={formatDate(receipt.issuedAt ?? receipt.paidAt)} />
            <ReceiptLine label="Payment reference" value={receipt.reference} mono />
          </dl>
        </div>

        <aside className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-3 text-center">
          {qrUrl && !qrFailed ? (
            // QR provider receives only the opaque receipt number and verification URL.
            // The verification endpoint still requires an authenticated platform admin.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrUrl}
              width={144}
              height={144}
              alt="QR code for administrator receipt verification"
              className="size-36 rounded-md"
              referrerPolicy="no-referrer"
              onError={() => setQrFailed(true)}
            />
          ) : (
            <div className="flex size-36 flex-col items-center justify-center rounded-md bg-slate-50 px-3 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Enter this code
              </p>
              <p className="mt-2 break-all font-mono text-xs font-bold text-blue-900">
                {receipt.receiptNumber}
              </p>
              <p className="mt-2 text-[9px] leading-3 text-slate-500">Admin receipt lookup</p>
            </div>
          )}
          <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-blue-800">
            Admin verification
          </p>
          <p className="mt-1 text-[10px] leading-4 text-slate-500">
            Scan while signed in with payment audit access.
          </p>
        </aside>
      </div>

      <footer className="relative z-10 flex flex-col gap-1 border-t border-slate-100 bg-slate-50 px-5 py-4 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <p>
          {sandbox
            ? 'Sandbox transaction. No real money was charged.'
            : 'Issued after confirmation from the payment provider.'}
        </p>
        <p className="font-mono text-slate-400">Keep this receipt for your records</p>
      </footer>
    </section>
  );
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat('en-UG', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(timestamp),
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
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
        {label}
      </dt>
      <dd
        className={
          mono
            ? 'mt-1 break-all font-mono text-[11px] font-semibold text-slate-800'
            : 'mt-1 break-words font-semibold text-slate-800'
        }
      >
        {value}
      </dd>
    </div>
  );
}
