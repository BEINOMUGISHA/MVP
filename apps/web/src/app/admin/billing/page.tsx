import { formatDate, formatDateTime } from '@webinfo-net/shared';
import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import { VerifyPaymentButton } from '@/components/admin/verify-payment-button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableCellNumber,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getPlatformContext } from '@/lib/data/platform-context';
import { listPlatformInvoices, listPlatformPayments } from '@/lib/data/subscription-repository';
import { presentPaymentMethod } from '@/lib/subscription';

export const metadata: Metadata = {
  title: 'Billing — Platform administration',
  description: 'The invoices raised and the payments taken across the platform.',
};

/**
 * The platform's billing.
 *
 * Invoices say what is owed; payments say what arrived. They are kept apart
 * because an invoice that has been paid is not the same record as the money
 * that moved, and an operator chasing an overdue invoice needs to see both.
 */
export default async function AdminBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const context = await getPlatformContext();
  const { status } = await searchParams;

  const [invoices, payments] = await Promise.all([
    listPlatformInvoices({ status: status ?? 'all' }),
    listPlatformPayments(),
  ]);

  const outstanding = invoices.filter(
    (invoice) => invoice.status === 'issued' || invoice.status === 'draft',
  );

  return (
    <AdminFrame
      context={context}
      title="Billing"
      subtitle="Every invoice raised and every payment taken across the platform."
    >
      <div className="flex flex-col gap-6">
        <section className="rounded-2xl border border-ink-200/80 bg-white">
          <header className="flex items-baseline justify-between gap-3 border-b border-ink-100 px-5 py-4">
            <h2 className="font-display text-h5 font-bold text-ink-900">Invoices</h2>
            <p className="text-[13px] text-ink-500">
              {outstanding.length} outstanding of {invoices.length}
            </p>
          </header>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Agency</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Issued</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {invoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-ink-500">
                    No invoices yet.
                  </TableCell>
                </TableRow>
              ) : (
                invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell>
                      <span className="font-semibold text-ink-900">{invoice.invoiceNumber}</span>
                    </TableCell>
                    <TableCell>{invoice.agencyName}</TableCell>
                    <TableCell>{invoice.planName}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          invoice.status === 'paid'
                            ? 'soft'
                            : invoice.status === 'issued'
                              ? 'warning'
                              : invoice.status === 'uncollectible'
                                ? 'danger'
                                : 'neutral'
                        }
                      >
                        {invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {invoice.issuedAt ? formatDate(invoice.issuedAt) : '—'}
                    </TableCell>
                    <TableCellNumber>
                      {invoice.amount.toLocaleString('en-UG')} {invoice.currency}
                    </TableCellNumber>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </section>

        <section className="rounded-2xl border border-ink-200/80 bg-white">
          <header className="border-b border-ink-100 px-5 py-4">
            <h2 className="font-display text-h5 font-bold text-ink-900">Payments</h2>
            <p className="mt-1 text-[13px] text-ink-500">
              A payment is recorded as pending until it is confirmed. Only a confirmed payment
              renews a subscription.
            </p>
          </header>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reference</TableHead>
                <TableHead>Agency</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Recorded</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Confirm</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {payments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-ink-500">
                    No payments yet.
                  </TableCell>
                </TableRow>
              ) : (
                payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>
                      <span className="font-semibold text-ink-900">
                        {payment.providerReference}
                      </span>
                      <span className="block text-[12px] text-ink-500">{payment.provider}</span>
                    </TableCell>
                    <TableCell>{payment.agencyName}</TableCell>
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
                      {payment.failureReason ? (
                        <span className="mt-1 block text-[12px] text-danger">
                          {payment.failureReason}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(payment.createdAt)}
                    </TableCell>
                    <TableCellNumber>
                      {payment.amount.toLocaleString('en-UG')} {payment.currency}
                    </TableCellNumber>
                    <TableCell>
                      {payment.status === 'pending' ? (
                        <VerifyPaymentButton
                          provider={payment.provider}
                          providerReference={payment.providerReference}
                        />
                      ) : (
                        <span className="text-[13px] text-ink-400">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </section>
      </div>
    </AdminFrame>
  );
}
