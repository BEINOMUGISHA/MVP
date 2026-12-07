import { formatCurrency } from '@webinfo-net/shared';
import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import {
  AdminFilterBar,
  AdminNotice,
  AdminPager,
  AdminTable,
  AdminUnreachable,
  DateCell,
  MetricGrid,
  MetricTile,
  StatusPill,
  toneForStatus,
  type AdminColumn,
} from '@/components/admin/admin-ui';
import { getPlatformContext } from '@/lib/data/platform-context';
import {
  getPlatformFinance,
  listPlatformRefunds,
  type PlatformRefundSummary,
} from '@/lib/data/platform-admin-repository';

import { decideRefundAction } from '../actions';

export const metadata: Metadata = {
  title: 'Refunds — Platform administration',
  description: 'The refund requests waiting for a decision, and the refunds that have been paid.',
};

/**
 * Refund requests.
 *
 * A refund reaches this queue when the gateway could not return the money by
 * itself. The customer is owed it either way; what is missing is the hand.
 *
 * Completing a refund writes the money back onto the payment and updates
 * the refunded total, because that total is what the revenue figures read.
 */
export default async function AdminRefundsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    search?: string;
    page?: string;
    notice?: string;
    message?: string;
  }>;
}) {
  const context = await getPlatformContext();
  const { status, search, page, notice, message } = await searchParams;

  const [refunds, finance] = await Promise.all([
    listPlatformRefunds({
      status: status ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
    getPlatformFinance(),
  ]);

  const waiting = refunds?.rows.filter((row) => row.status === 'pending') ?? [];
  const waitingAmount = waiting.reduce((total, row) => total + row.amount, 0);

  const columns: AdminColumn<PlatformRefundSummary>[] = [
    {
      key: 'payment',
      header: 'Payment',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.reference}</p>
          <p className="text-[12px] text-ink-500">{row.refundReference}</p>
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
      key: 'agency',
      header: 'Agency',
      render: (row) => (
        <div>
          <p>{row.agencyName ?? '—'}</p>
          {row.purpose ? <p className="text-[12px] text-ink-500">{row.purpose}</p> : null}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      render: (row) => formatCurrency(row.amount),
    },
    {
      key: 'reason',
      header: 'Reason',
      render: (row) => (
        <span className="max-w-[220px] text-[12px] text-ink-600">
          {row.reason ?? '—'}
          {row.requestedBy ? (
            <span className="mt-1 block text-ink-500">Asked for by {row.requestedBy}</span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusPill label={row.status} tone={toneForStatus(row.status)} />,
    },
    {
      key: 'waiting',
      header: 'Waiting',
      render: (row) =>
        row.status === 'pending' ? (
          <span className={row.waitingDays > 3 ? 'font-semibold text-danger' : undefined}>
            {row.waitingDays === 0 ? 'Today' : `${row.waitingDays} days`}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'requested',
      header: 'Requested',
      render: (row) => <DateCell value={row.initiatedAt} />,
    },
    {
      key: 'decision',
      header: 'Decision',
      render: (row) =>
        row.status !== 'pending' ? (
          <span className="text-[12px] text-ink-500">Decided</span>
        ) : (
          <form action={decideRefundAction} className="flex flex-col gap-2">
            <input type="hidden" name="refundId" value={row.id} />
            <input type="hidden" name="back" value="/admin/refunds" />
            <textarea
              name="reason"
              aria-label="What you did, or why the money is not going back"
              rows={2}
              required
              placeholder="Say what you did, or why the money is not going back."
              className="w-64 rounded-lg border border-ink-200 px-2 py-1.5 text-[12px] outline-none focus:border-emerald-600"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                name="decision"
                value="completed"
                className="rounded-lg bg-emerald-900 px-2.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800"
              >
                Return the money
              </button>
              <button
                type="submit"
                name="decision"
                value="declined"
                className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-[12px] font-semibold text-danger transition-colors hover:bg-danger/20"
              >
                Decline
              </button>
            </div>
          </form>
        ),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Refunds"
      subtitle="The refund requests waiting for a decision. Returning the money updates the payment's refunded total, so the books stay true."
    >
      <div className="flex flex-col gap-6">
        <AdminNotice notice={notice} message={message} />

        <MetricGrid>
          <MetricTile
            label="Waiting"
            value={waiting.length.toLocaleString('en-UG')}
            hint="Requests to decide"
            tone={waiting.length > 0 ? 'warning' : 'neutral'}
          />
          <MetricTile label="Waiting amount" value={formatCurrency(waitingAmount)} />
          <MetricTile
            label="Refunded so far"
            value={formatCurrency(finance?.refunded ?? 0)}
            tone="danger"
          />
          <MetricTile label="Collected" value={formatCurrency(finance?.collected ?? 0)} />
          <MetricTile label="Net" value={formatCurrency(finance?.net ?? 0)} tone="positive" />
        </MetricGrid>

        <AdminFilterBar
          search={search}
          searchPlaceholder="Search a reference, payer or reason…"
          filters={[
            {
              name: 'status',
              label: 'Status',
              options: [
                { value: 'all', label: 'All' },
                { value: 'pending', label: 'Waiting' },
                { value: 'succeeded', label: 'Returned' },
                { value: 'failed', label: 'Declined' },
              ],
            },
          ]}
        />

        {refunds ? (
          <>
            <AdminTable
              columns={columns}
              rows={refunds.rows}
              rowKey={(row) => row.id}
              emptyMessage="No refund matches that filter."
              emptyHint="Refunds appear here when a gateway cannot return the money by itself."
            />
            <AdminPager
              page={refunds.page}
              pageCount={refunds.pageCount}
              total={refunds.total}
              pageSize={refunds.pageSize}
              basePath="/admin/refunds"
              query={{ status, search }}
            />
          </>
        ) : (
          <AdminUnreachable what="The refund queue" />
        )}
      </div>
    </AdminFrame>
  );
}
