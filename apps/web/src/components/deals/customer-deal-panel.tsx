'use client';

import { Building2, CheckCircle2, FileCheck2, Receipt, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { InAppPayment } from '@/components/payments/in-app-payment';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export interface CustomerDealDetail {
  deal: {
    id: string;
    title: string;
    kind: 'rental' | 'purchase';
    stage: string;
    dealValue: number;
    currency: string;
    createdAt: number;
    updatedAt: number;
    completedAt: number | null;
  };
  property: {
    id: string;
    slug: string | null;
    title: string;
    area: string | null;
    district: string;
  } | null;
  agency: {
    id: string;
    name: string;
    phone: string;
  } | null;
  agreement: {
    id: string;
    status: string;
    reference: string | null;
  } | null;
  payments: Array<{
    id: string;
    kind: string;
    amount: number;
    amountPaid: number;
    currency: string;
    status: string;
    method: string | null;
    reference: string | null;
    paidAt: number | null;
    notes: string | null;
  }>;
  receipts: Array<{
    paymentId: string;
    receiptNumber: string;
    reference: string;
    amount: number;
    currency: string;
    provider: string;
    paidAt: number;
  }>;
  settlement: {
    grossAmount: number;
    commissionAmount: number;
    commissionStatus: 'settled' | 'pending-completion';
    landlordPayout: number;
    currency: string;
  };
}

export function CustomerDealPanel({ detail }: { detail: CustomerDealDetail }) {
  const router = useRouter();

  const outstandingPayment = detail.payments.find(
    (payment) =>
      payment.status !== 'paid' &&
      payment.status !== 'refunded' &&
      payment.amount > payment.amountPaid,
  );

  const paidTotal = detail.payments.reduce((sum, item) => sum + item.amountPaid, 0);

  return (
    <div className="flex flex-col gap-6">
      {/* Step 11 Header & Deal Overview */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <Building2 className="size-5 text-emerald-700" aria-hidden />
              {detail.property?.title ?? detail.deal.title}
            </CardTitle>
            <Badge variant={detail.deal.stage === 'completed' ? 'action' : 'gold'} size="md">
              {detail.deal.stage.replace(/-/g, ' ')}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-ink-200 bg-surface-canvas p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-ink-400">
              Agreed value
            </p>
            <p className="mt-1 font-display text-xl font-bold text-ink-900">
              {detail.deal.dealValue.toLocaleString('en-UG')} {detail.deal.currency}
            </p>
          </div>
          <div className="rounded-xl border border-ink-200 bg-surface-canvas p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-ink-400">
              Paid so far
            </p>
            <p className="mt-1 font-display text-xl font-bold text-emerald-800">
              {paidTotal.toLocaleString('en-UG')} {detail.deal.currency}
            </p>
          </div>
          <div className="rounded-xl border border-ink-200 bg-surface-canvas p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-ink-400">Agency</p>
            <p className="mt-1 text-[14px] font-semibold text-ink-900">
              {detail.agency?.name ?? 'Verified agency'}
            </p>
            {detail.agency?.phone ? (
              <p className="text-[12px] text-ink-500">{detail.agency.phone}</p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Step 11: Final Payment Checkout */}
      {outstandingPayment && detail.agency ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileCheck2 className="size-5 text-emerald-700" aria-hidden />
              Agree and make final payment
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-[13px] text-ink-600">
              Complete the final payment for{' '}
              <span className="font-semibold text-ink-900">
                {detail.property?.title ?? detail.deal.title}
              </span>{' '}
              securely via MTN MoMo, Airtel Money, or Card/Flutterwave. Your official Final Payment
              Receipt issues as soon as the payment clears.
            </p>

            <InAppPayment
              purpose="authorized-transaction"
              relatedId={outstandingPayment.id}
              agencyId={detail.agency.id}
              amount={Math.max(0, outstandingPayment.amount - outstandingPayment.amountPaid)}
              currency={outstandingPayment.currency}
              narration={`Final payment for ${detail.deal.title}`}
              label={`Pay final ${(
                outstandingPayment.amount - outstandingPayment.amountPaid
              ).toLocaleString('en-UG')} ${outstandingPayment.currency}`}
              onSettled={() => {
                router.refresh();
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      {/* Step 11: Final Payment Receipts */}
      {detail.receipts.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="size-5 text-emerald-700" aria-hidden />
              Final payment receipt
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {detail.receipts.map((receipt) => (
              <div
                key={receipt.receiptNumber}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4"
              >
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-emerald-900">
                    <CheckCircle2 className="size-4" aria-hidden />
                    {receipt.receiptNumber}
                  </span>
                  <p className="mt-1 text-[12px] text-ink-600">
                    Ref {receipt.reference} · {receipt.provider} ·{' '}
                    {new Date(receipt.paidAt).toLocaleString('en-UG')}
                  </p>
                </div>
                <p className="font-display text-lg font-bold text-ink-900">
                  {receipt.amount.toLocaleString('en-UG')} {receipt.currency}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Step 12: Commission & Landlord Payout Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-emerald-700" aria-hidden />
            Settlement breakdown
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-ink-200 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-ink-400">
              Final payment
            </p>
            <p className="mt-1 text-lg font-bold text-ink-900">
              {detail.settlement.grossAmount.toLocaleString('en-UG')} {detail.settlement.currency}
            </p>
          </div>
          <div className="rounded-xl border border-ink-200 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-ink-400">
              Web Info-Net &amp; agency commission
            </p>
            <p className="mt-1 text-lg font-bold text-emerald-800">
              {detail.settlement.commissionAmount.toLocaleString('en-UG')}{' '}
              {detail.settlement.currency}
            </p>
            <p className="text-[11px] text-ink-500">
              {detail.settlement.commissionStatus === 'settled'
                ? 'Commission ledger settled'
                : 'Confirmed when deal completes'}
            </p>
          </div>
          <div className="rounded-xl border border-ink-200 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-ink-400">
              Landlord payout
            </p>
            <p className="mt-1 text-lg font-bold text-ink-900">
              {detail.settlement.landlordPayout.toLocaleString('en-UG')}{' '}
              {detail.settlement.currency}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
