import { formatDate, formatDateTime } from '@webinfo-net/shared';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableCellNumber,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/ui/states';
import { Receipt } from 'lucide-react';

import { presentPaymentMethod, presentSubscriptionEvent } from '@/lib/subscription';

import type {
  SubscriptionEventSummary,
  SubscriptionInvoiceSummary,
  SubscriptionPaymentSummary,
} from '@/lib/data/subscription-repository';

/**
 * The billing history.
 *
 * Invoices, payments and the events that produced them are shown together,
 * because the question an agency actually has — "why is my subscription in
 * this state?" — is answered by reading all three.
 */

const INVOICE_TONE: Record<string, 'soft' | 'warning' | 'danger' | 'neutral'> = {
  paid: 'soft',
  issued: 'warning',
  draft: 'neutral',
  void: 'neutral',
  uncollectible: 'danger',
};

export function BillingHistory({
  invoices,
  payments,
  events,
}: {
  invoices: SubscriptionInvoiceSummary[];
  payments: SubscriptionPaymentSummary[];
  events: SubscriptionEventSummary[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader eyebrow="Billing">
          <CardTitle>Invoices</CardTitle>
        </CardHeader>

        <CardContent className="p-0">
          {invoices.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No invoices yet"
              description="When your plan is billed, the invoice appears here."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell>
                      <span className="font-semibold text-ink-900">{invoice.invoiceNumber}</span>
                      <span className="block text-[12px] text-ink-500">
                        {invoice.issuedAt ? formatDate(invoice.issuedAt) : 'Not issued'}
                      </span>
                    </TableCell>
                    <TableCell>{invoice.planName}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(invoice.periodStart)} → {formatDate(invoice.periodEnd)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={INVOICE_TONE[invoice.status] ?? 'neutral'}>
                        {invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
                      </Badge>
                    </TableCell>
                    <TableCellNumber>
                      {invoice.amount.toLocaleString('en-UG')} {invoice.currency}
                    </TableCellNumber>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader eyebrow="Billing">
          <CardTitle>Payments</CardTitle>
          <p className="text-body-sm text-ink-500">
            A payment is recorded as pending until the provider confirms it. Only a confirmed
            payment renews a subscription.
          </p>
        </CardHeader>

        <CardContent className="p-0">
          {payments.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No payments yet"
              description="Record a payment once you have made one."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Recorded</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>
                      <span className="font-semibold text-ink-900">
                        {payment.providerReference}
                      </span>
                      <span className="block text-[12px] text-ink-500">{payment.provider}</span>
                    </TableCell>
                    <TableCell>{presentPaymentMethod(payment.method)}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          payment.status === 'verified'
                            ? 'soft'
                            : payment.status === 'failed'
                              ? 'danger'
                              : payment.status === 'pending'
                                ? 'warning'
                                : 'neutral'
                        }
                      >
                        {payment.status.charAt(0).toUpperCase() + payment.status.slice(1)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {payment.paidAt ? formatDateTime(payment.paidAt) : '—'}
                    </TableCell>
                    <TableCellNumber>
                      {payment.amount.toLocaleString('en-UG')} {payment.currency}
                    </TableCellNumber>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader eyebrow="History">
          <CardTitle>What has happened</CardTitle>
        </CardHeader>

        <CardContent className="p-0">
          {events.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="Nothing recorded yet"
              description="Every change to your subscription is recorded here."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead>When</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {events.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell>
                      <span className="font-semibold text-ink-900">
                        {presentSubscriptionEvent(event.type)}
                      </span>
                      {event.amount !== undefined ? (
                        <span className="block text-[12px] text-ink-500">
                          {event.amount.toLocaleString('en-UG')} {event.currency}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>{event.fromPlanCode ?? '—'}</TableCell>
                    <TableCell>{event.toPlanCode ?? '—'}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(event.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
