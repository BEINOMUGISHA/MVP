'use client';

import { CheckCircle2, Clock, CreditCard, MapPinned, ShieldCheck, TicketCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InAppPayment } from '@/components/payments/in-app-payment';
import { SystemReceipt, type SystemReceiptData } from '@/components/payments/system-receipt';
import type { PassPackage } from '@/lib/data/types';
import { cn } from '@/lib/utils';

/**
 * The catalogue of multi-property viewing passes.
 *
 * A pass is a bundle of *credits*. One credit authorises one viewing of an
 * eligible property, so a customer who buys three credits may see three
 * properties — and the agency decides which properties those are, which
 * agencies are covered, and what the terms are.
 *
 * Everything on the card is administrator-configured: the price, the number
 * of credits, how long they last, and the three policies. Nothing on this
 * page is a default.
 */

/** The label shown for each kind of package. */
const TYPE_LABEL: Record<PassPackage['packageType'], string> = {
  'three-property': 'Three-property pass',
  'five-property': 'Five-property pass',
  'ten-property': 'Ten-property pass',
  custom: 'Custom package',
  promotional: 'Promotional pass',
  agency: 'Agency-specific pass',
  'platform-wide': 'Platform-wide pass',
};

/** The label shown for each scope. */
const SCOPE_LABEL: Record<PassPackage['scope'], string> = {
  agency: 'This agency’s listings',
  participating: 'Participating agencies',
  'platform-wide': 'Every agency on the platform',
};

/**
 * One package on sale.
 */
function PackageCard({ pkg }: { pkg: PassPackage }) {
  const router = useRouter();
  const [paying, setPaying] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [receipt, setReceipt] = React.useState<SystemReceiptData | null>(null);
  const [receiptError, setReceiptError] = React.useState<string | null>(null);
  const [paymentReference, setPaymentReference] = React.useState<string | null>(null);
  const [sandboxPayment, setSandboxPayment] = React.useState(false);

  async function loadReceipt(reference: string) {
    setDone(true);
    setPaymentReference(reference);
    setReceiptError(null);
    try {
      const response = await fetch(
        `/api/payments/receipt?reference=${encodeURIComponent(reference)}`,
      );
      const body = (await response.json()) as { receipt?: SystemReceiptData; error?: string };
      if (!response.ok || !body.receipt) {
        setReceiptError(body.error ?? 'Payment confirmed. Your receipt is still being prepared.');
        return;
      }
      setReceipt(body.receipt);
      setDone(true);
    } catch {
      setReceiptError('Payment confirmed. Reopen your wallet to load the system receipt.');
    }
  }

  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        eyebrow={
          pkg.promoLabel ? <span className="text-gold-600">{pkg.promoLabel}</span> : undefined
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>{pkg.name}</CardTitle>
            <CardDescription className="mt-1">
              {TYPE_LABEL[pkg.packageType]} · {SCOPE_LABEL[pkg.scope]}
            </CardDescription>
          </div>
          <Badge variant="gold" size="lg">
            UGX {pkg.price.toLocaleString('en-UG')}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        {pkg.description ? (
          <p className="text-[13px] leading-relaxed text-ink-600">{pkg.description}</p>
        ) : null}

        <ul className="flex flex-col gap-2.5 text-[13px] text-ink-700">
          <li className="flex items-start gap-2.5">
            <TicketCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
            <span>
              <span className="font-semibold">{pkg.credits} credits</span> — one credit for each
              property you view.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <Clock className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
            <span>Valid for {pkg.validityDays} days from the moment your payment settles.</span>
          </li>
          <li className="flex items-start gap-2.5">
            <MapPinned className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
            <span>{SCOPE_LABEL[pkg.scope]}.</span>
          </li>
          {pkg.eligiblePropertyIds.length > 0 ? (
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
              <span>Limited to {pkg.eligiblePropertyIds.length} listed propert</span>
              {pkg.eligiblePropertyIds.length === 1 ? 'y' : 'ies'}.
            </li>
          ) : null}
        </ul>

        {pkg.cancellationPolicy || pkg.refundPolicy || pkg.reschedulingPolicy ? (
          <dl className="flex flex-col gap-2 rounded-xl bg-ink-50/70 p-3.5 text-[12px] leading-relaxed">
            {pkg.cancellationPolicy ? (
              <div>
                <dt className="font-semibold text-ink-700">Cancellation</dt>
                <dd className="text-ink-500">{pkg.cancellationPolicy}</dd>
              </div>
            ) : null}
            {pkg.reschedulingPolicy ? (
              <div>
                <dt className="font-semibold text-ink-700">Rescheduling</dt>
                <dd className="text-ink-500">{pkg.reschedulingPolicy}</dd>
              </div>
            ) : null}
            {pkg.refundPolicy ? (
              <div>
                <dt className="font-semibold text-ink-700">Refunds</dt>
                <dd className="text-ink-500">{pkg.refundPolicy}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}

        <div className="mt-auto flex flex-col gap-2 border-t border-ink-100 pt-4">
          {done ? (
            <div className="flex flex-col gap-2">
              <p className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-[13px] text-emerald-900">
                <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {sandboxPayment
                    ? 'Sandbox payment confirmed. Your test credits are in your wallet.'
                    : 'Payment confirmed. Your credits are in your wallet now.'}
                </span>
              </p>
              <Button size="sm" variant="outline" asChild>
                <Link href="/wallet">Go to my wallet</Link>
              </Button>
              {receipt ? (
                <SystemReceipt receipt={receipt} itemLabel={pkg.name} sandbox={sandboxPayment} />
              ) : null}
              {receiptError ? (
                <div role="status" className="flex flex-col gap-2 text-[12px] text-ink-500">
                  <p>{receiptError}</p>
                  {paymentReference ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void loadReceipt(paymentReference)}
                    >
                      Load receipt
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : paying ? (
            <InAppPayment
              purpose="viewing-pass"
              relatedId={pkg.id}
              currency={pkg.currency}
              allowedMethods={['mobile-money']}
              label={`Pay UGX ${pkg.price.toLocaleString('en-UG')}`}
              onSettled={(payment) => {
                setSandboxPayment(payment.mode === 'sandbox');
                void loadReceipt(payment.reference);
                router.refresh();
              }}
            />
          ) : (
            <Button variant="action" size="md" onClick={() => setPaying(true)}>
              <CreditCard aria-hidden />
              Buy for UGX {pkg.price.toLocaleString('en-UG')}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * The catalogue.
 */
export function PassCatalogue({ packages }: { packages: PassPackage[] }) {
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {packages.map((pkg) => (
        <PackageCard key={pkg.id} pkg={pkg} />
      ))}
    </div>
  );
}

/**
 * A short explanation of how the credits work, shown above the catalogue.
 */
export function CreditExplainer() {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {[
        {
          icon: CreditCard,
          title: 'Pay once',
          detail: 'One payment buys a bundle of credits. Nothing is charged per viewing.',
        },
        {
          icon: TicketCheck,
          title: 'Spend them one by one',
          detail: 'Each credit reserves one viewing. It is spent only when the viewing happens.',
        },
        {
          icon: ShieldCheck,
          title: 'Cancel and get it back',
          detail: 'Cancel a booked viewing and the credit comes straight back to your wallet.',
        },
      ].map((item) => (
        <div
          key={item.title}
          className={cn(
            'flex items-start gap-3.5 rounded-xl border border-ink-200/80 bg-white p-4',
          )}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
            <item.icon className="size-4.5" aria-hidden />
          </span>
          <span>
            <span className="block font-display text-[15px] font-bold text-ink-900">
              {item.title}
            </span>
            <span className="mt-0.5 block text-[13px] text-ink-500">{item.detail}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
