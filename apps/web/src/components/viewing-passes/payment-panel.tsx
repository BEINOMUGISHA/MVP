'use client';

import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDateTime, presentInAppPaymentMethod } from '@webinfo-net/shared';

import type { GatewayPayment } from '@/lib/data/types';

/**
 * The payments the platform took.
 *
 * Every payment on this platform is taken by the app and confirmed by the
 * provider, so there is nothing here for an agency to confirm. The panel used
 * to have a "Confirm" button, and that button was the last place in the
 * product where a person could declare that money had arrived — the platform
 * believed the provider instead, which is the only account of a payment worth
 * having.
 *
 * What the agency gets here is therefore a record rather than a chore: what
 * was paid for, by whom, through which rail, and whether the provider has
 * confirmed it.
 */
export function PaymentPanel({ payments }: { payments: GatewayPayment[] }) {
  if (payments.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <p className="text-body-sm text-ink-500">No payments yet.</p>
        </CardContent>
      </Card>
    );
  }

  const settled = payments.filter((payment) => payment.status === 'succeeded');
  const waiting = payments.filter((payment) => payment.status !== 'succeeded');

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Reference</TableHead>
              <TableHead>For</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Taken</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell className="font-mono text-[12px] text-ink-700">
                  {payment.reference}
                </TableCell>
                <TableCell className="text-ink-600">{payment.purpose}</TableCell>
                <TableCell className="text-ink-600">
                  {presentInAppPaymentMethod(payment.method)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-ink-600">
                  {formatDateTime(payment.createdAt)}
                </TableCell>
                <TableCell>
                  <Badge
                    size="sm"
                    variant={
                      payment.status === 'succeeded'
                        ? 'soft'
                        : payment.status === 'failed'
                          ? 'danger'
                          : payment.status === 'refunded' || payment.status === 'partially-refunded'
                            ? 'warning'
                            : 'info'
                    }
                    dot
                  >
                    {payment.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums text-ink-900">
                  UGX {payment.amount.toLocaleString('en-UG')}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <p className="text-[12px] text-ink-500">
        {settled.length} confirmed by the provider · {waiting.length} still settling. Credits reach
        the customer&rsquo;s wallet the moment the provider confirms the payment.
      </p>
    </div>
  );
}
