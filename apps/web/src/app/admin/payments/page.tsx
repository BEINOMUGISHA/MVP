import { formatCurrency } from '@webinfo-net/shared';
import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import { ReceiptVerifier } from '@/components/admin/receipt-verifier';
import {
  AdminFilterBar,
  AdminNotice,
  AdminPager,
  AdminTable,
  AdminUnreachable,
  DateCell,
  MetricGrid,
  MetricTile,
  SectionHeading,
  StatusPill,
  toneForStatus,
  type AdminColumn,
} from '@/components/admin/admin-ui';
import { getPlatformContext } from '@/lib/data/platform-context';
import {
  getPlatformFinance,
  listPlatformPayments,
  listUnreconciledPayments,
  type PlatformPaymentSummary,
} from '@/lib/data/platform-admin-repository';

export const metadata: Metadata = {
  title: 'Payments — Platform administration',
  description: 'Every payment the platform has taken, and the ones waiting to be signed off.',
};

/**
 * Payment reconciliation.
 *
 * The screen answers one question: **do the platform's books and the
 * provider's books agree?** Where they do not, the difference is a
 * discrepancy — and the dangerous kind is the one where the platform says
 * it took the money but the provider never reported it.
 */
export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    purpose?: string;
    search?: string;
    page?: string;
    notice?: string;
    message?: string;
    verifyReceipt?: string;
  }>;
}) {
  const context = await getPlatformContext();
  const { status, purpose, search, page, notice, message, verifyReceipt } = await searchParams;

  const [finance, unreconciled, payments] = await Promise.all([
    getPlatformFinance(),
    listUnreconciledPayments({ search: search || undefined }),
    listPlatformPayments({
      status: status ?? 'all',
      purpose: purpose ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
  ]);

  const unreconciledColumns: AdminColumn<PlatformPaymentSummary>[] = [
    {
      key: 'reference',
      header: 'Reference',
      render: (row) => <span className="font-semibold text-ink-900">{row.reference}</span>,
    },
    {
      key: 'purpose',
      header: 'Purpose',
      render: (row) => <span className="text-[12px] text-ink-600">{row.purpose}</span>,
    },
    {
      key: 'provider',
      header: 'Provider',
      render: (row) => (
        <div>
          <p>{row.provider}</p>
          <p className="text-[12px] text-ink-500">{row.method}</p>
        </div>
      ),
    },
    {
      key: 'payer',
      header: 'Payer',
      render: (row) => (
        <div>
          <p>{row.payerName ?? '—'}</p>
          <p className="text-[12px] text-ink-500">{row.payerPhone ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      render: (row) => (
        <span>
          {formatCurrency(row.amount)}
          {row.refundedAmount > 0 ? (
            <span className="block text-[12px] font-normal text-ink-500">
              less {formatCurrency(row.refundedAmount)} refunded
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => row.agencyName ?? '—',
    },
    {
      key: 'settled',
      header: 'Settled',
      render: (row) => <DateCell value={row.settledAt} />,
    },
    {
      key: 'waiting',
      header: 'Waiting',
      render: (row) =>
        row.waitingDays === undefined ? (
          '—'
        ) : (
          <span className={row.waitingDays > 3 ? 'font-semibold text-danger' : undefined}>
            {row.waitingDays === 0 ? 'Today' : `${row.waitingDays} days`}
          </span>
        ),
    },
  ];

  const paymentColumns: AdminColumn<PlatformPaymentSummary>[] = [
    {
      key: 'reference',
      header: 'Reference',
      render: (row) => <span className="font-semibold text-ink-900">{row.reference}</span>,
    },
    {
      key: 'purpose',
      header: 'Purpose',
      render: (row) => <span className="text-[12px] text-ink-600">{row.purpose}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div>
          <StatusPill label={row.status} tone={toneForStatus(row.status)} />
          {row.failureReason ? (
            <p className="mt-1 max-w-[200px] text-[12px] text-ink-500">{row.failureReason}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'mode',
      header: 'Mode',
      render: (row) => (
        <StatusPill label={row.mode} tone={row.mode === 'live' ? 'neutral' : 'warning'} />
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      render: (row) => (
        <span>
          {formatCurrency(row.amount)}
          {row.refundedAmount > 0 ? (
            <span className="block text-[12px] font-normal text-ink-500">
              {formatCurrency(row.refundedAmount)} back
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'reconciled',
      header: 'Signed off',
      render: (row) =>
        row.reconciled ? (
          <StatusPill label="signed off" tone="positive" />
        ) : (
          <StatusPill label="unsigned" tone="warning" />
        ),
    },
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => row.agencyName ?? '—',
    },
    {
      key: 'created',
      header: 'Taken',
      render: (row) => <DateCell value={row.createdAt} />,
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Payments"
      subtitle="What the platform has taken, and what has not yet been checked against the provider's statement."
    >
      <div className="flex flex-col gap-8">
        <AdminNotice notice={notice} message={message} />

        <ReceiptVerifier initialReceiptNumber={verifyReceipt} />

        {finance ? (
          <MetricGrid>
            <MetricTile label="Collected" value={formatCurrency(finance.collected)} />
            <MetricTile label="Refunded" value={formatCurrency(finance.refunded)} />
            <MetricTile label="Net" value={formatCurrency(finance.net)} tone="positive" />
            <MetricTile
              label="Unsigned"
              value={finance.unreconciled.toLocaleString('en-UG')}
              hint="Money with nobody's name on it"
              tone={finance.unreconciled > 0 ? 'danger' : 'neutral'}
            />
            <MetricTile
              label="Refunds waiting"
              value={finance.pendingRefunds.toLocaleString('en-UG')}
              tone={finance.pendingRefunds > 0 ? 'warning' : 'neutral'}
            />
          </MetricGrid>
        ) : null}

        <section>
          <SectionHeading
            title="Waiting to be signed off"
            description="A settled payment the provider has not confirmed. A payment that says it succeeded but never arrived looks exactly like this."
          />
          {unreconciled ? (
            <AdminTable
              columns={unreconciledColumns}
              rows={unreconciled.rows}
              rowKey={(row) => row.id}
              emptyMessage="Every settled payment has been signed off."
              emptyHint="Nothing is waiting for a person."
            />
          ) : (
            <AdminUnreachable what="The unsigned payments list" />
          )}
        </section>

        <section>
          <SectionHeading title="Every payment" description="The whole ledger, newest first." />
          <AdminFilterBar
            search={search}
            searchPlaceholder="Search a reference or payer…"
            filters={[
              {
                name: 'status',
                label: 'Status',
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'pending', label: 'Pending' },
                  { value: 'processing', label: 'Processing' },
                  { value: 'succeeded', label: 'Succeeded' },
                  { value: 'failed', label: 'Failed' },
                  { value: 'cancelled', label: 'Cancelled' },
                  { value: 'refunded', label: 'Refunded' },
                  { value: 'partially-refunded', label: 'Partly refunded' },
                  { value: 'reversed', label: 'Reversed' },
                ],
              },
              {
                name: 'purpose',
                label: 'Purpose',
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'viewing-pass', label: 'Viewing pass' },
                  { value: 'rent', label: 'Rent' },
                  { value: 'agency-subscription', label: 'Subscription' },
                  { value: 'property-management-fee', label: 'Management fee' },
                  { value: 'authorized-transaction', label: 'Authorised transaction' },
                ],
              },
            ]}
          />
          {payments ? (
            <>
              <div className="mt-4">
                <AdminTable
                  columns={paymentColumns}
                  rows={payments.rows}
                  rowKey={(row) => row.id}
                  emptyMessage="No payment matches that filter."
                />
              </div>
              <AdminPager
                page={payments.page}
                pageCount={payments.pageCount}
                total={payments.total}
                pageSize={payments.pageSize}
                basePath="/admin/payments"
                query={{ status, purpose, search }}
              />
            </>
          ) : (
            <AdminUnreachable what="The payment list" />
          )}
        </section>
      </div>
    </AdminFrame>
  );
}
