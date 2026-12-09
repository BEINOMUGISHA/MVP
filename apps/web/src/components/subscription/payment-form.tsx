'use client';

import { useRouter } from 'next/navigation';
import * as React from 'react';

import { InAppPayment } from '@/components/payments/in-app-payment';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import type { SubscriptionInvoiceSummary } from '@/lib/data/subscription-repository';

/**
 * Pay for the agency's subscription.
 *
 * The agency used to type in the provider's reference and wait for somebody
 * to confirm it. It no longer does either: the agency pays in the app, on
 * mobile money, a card or a bank transfer, and the provider tells the platform
 * that the money arrived. The plan renews the moment that happens, with
 * nobody pressing a button.
 *
 * The amount on the screen is the server's, not the browser's — the gateway
 * prices the bill and the app shows what the gateway said.
 */
export function PaymentForm({
  subscriptionId,
  invoices,
}: {
  /** The subscription being paid for. */
  subscriptionId?: string;
  /** The invoices that are still outstanding. */
  invoices: SubscriptionInvoiceSummary[];
}) {
  const router = useRouter();

  const unpaid = invoices.filter((invoice) => invoice.status === 'issued');
  const due = unpaid.reduce((total, invoice) => total + invoice.amount, 0);

  return (
    <Card>
      <CardHeader eyebrow="Billing">
        <CardTitle>Pay your subscription</CardTitle>
        <p className="text-body-sm text-ink-500">
          Pay here, on mobile money, a card or a bank transfer. We confirm it with the provider and
          your plan renews the moment it lands — there is nothing to send us and nobody to wait for.
        </p>
      </CardHeader>

      <CardContent>
        {subscriptionId ? (
          <InAppPayment
            purpose="agency-subscription"
            relatedId={subscriptionId}
            label="Pay now"
            onSettled={() => router.refresh()}
          />
        ) : (
          <p className="text-[13px] text-ink-500">There is no subscription to pay yet.</p>
        )}

        {unpaid.length > 0 ? (
          <p className="mt-4 text-[12px] text-ink-500">
            {unpaid.length} invoice{unpaid.length === 1 ? '' : 's'} outstanding — UGX{' '}
            {due.toLocaleString('en-UG')}. The payment above settles the oldest one.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
