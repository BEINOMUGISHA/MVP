'use client';

import { BadgeCheck, CircleSlash } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDateTime } from '@webinfo-net/shared';

import type { WalletPayment } from '@/lib/data/types';

/**
 * The payments waiting to be settled.
 *
 * A customer's purchase is *recorded* the moment they pay; the credits are
 * issued when the payment is *verified*. That is the rule that stops credits
 * from appearing for money that never arrived, so this panel is where the
 * agency says the money is in.
 *
 * Confirming the same payment twice is harmless: the backend returns the pass
 * the first confirmation created and issues nothing further.
 */
export function PaymentPanel({ payments }: { payments: WalletPayment[] }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const pending = payments.filter((payment) => payment.status === 'pending');
  const settled = payments.filter((payment) => payment.status !== 'pending');

  /** Confirm that the money has arrived. */
  const confirm = async (payment: WalletPayment) => {
    setBusy(payment.id);
    setError(null);

    try {
      const response = await fetch(`/api/viewing-passes/payments/${payment.id}`, {
        method: 'POST',
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The payment could not be confirmed.');
        return;
      }

      router.refresh();
    } catch {
      setError('The payment could not be confirmed. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  if (payments.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <p className="text-body-sm text-ink-500">No payments yet.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/5 p-3 text-[13px] text-danger"
        >
          <CircleSlash className="mt-px size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Reference</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Recorded</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell className="font-mono text-[12px] text-ink-700">
                  {payment.paymentReference}
                </TableCell>
                <TableCell className="capitalize text-ink-600">{payment.method}</TableCell>
                <TableCell className="whitespace-nowrap text-ink-600">
                  {formatDateTime(payment.createdAt)}
                </TableCell>
                <TableCell>
                  <Badge
                    size="sm"
                    variant={
                      payment.status === 'verified'
                        ? 'soft'
                        : payment.status === 'failed'
                          ? 'danger'
                          : payment.status === 'refunded'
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
                <TableCell className="text-right">
                  {payment.status === 'pending' ? (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => confirm(payment)}
                      loading={busy === payment.id}
                    >
                      <BadgeCheck aria-hidden />
                      Confirm
                    </Button>
                  ) : (
                    <span className="text-[12px] text-ink-400">—</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <p className="text-[12px] text-ink-500">
        {pending.length} waiting · {settled.length} settled. Confirming a payment issues the credits
        to the customer&rsquo;s wallet.
      </p>
    </div>
  );
}
