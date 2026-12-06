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
  SectionHeading,
  StatusPill,
  toneForStatus,
  type AdminColumn,
} from '@/components/admin/admin-ui';
import { getPlatformContext } from '@/lib/data/platform-context';
import {
  getPlatformFinance,
  listPlatformCommissionApprovals,
  listPlatformCommissions,
  listPlatformSettlements,
  type PlatformCommissionApprovalSummary,
  type PlatformCommissionSummary,
  type PlatformSettlementSummary,
} from '@/lib/data/platform-admin-repository';

export const metadata: Metadata = {
  title: 'Commissions — Platform administration',
  description: 'What has been earned, what is waiting for approval, and what has been settled.',
};

/**
 * Commission monitoring.
 *
 * Three things are worth watching: what has been calculated, what has been
 * promised but not paid, and what is sitting waiting for a signature. A
 * settlement that says it is paid but has no money against it is the one
 * that matters.
 */
export default async function AdminCommissionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    decision?: string;
    search?: string;
    page?: string;
    notice?: string;
    message?: string;
  }>;
}) {
  const context = await getPlatformContext();
  const { status, decision, search, page, notice, message } = await searchParams;

  const [commissions, settlements, approvals, finance] = await Promise.all([
    listPlatformCommissions({
      status: status ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
    listPlatformSettlements({ search: search || undefined }),
    listPlatformCommissionApprovals({ decision: decision ?? 'all' }),
    getPlatformFinance(),
  ]);

  const unpaid = settlements?.rows.filter((row) => row.isUnpaid) ?? [];

  const commissionColumns: AdminColumn<PlatformCommissionSummary>[] = [
    {
      key: 'beneficiary',
      header: 'Beneficiary',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">
            {row.agentName ?? row.beneficiaryLabel ?? row.type}
          </p>
          <p className="text-[12px] text-ink-500">{row.beneficiaryType ?? row.type}</p>
        </div>
      ),
    },
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => row.agencyName,
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      render: (row) => formatCurrency(row.amount),
    },
    {
      key: 'rate',
      header: 'Rate',
      numeric: true,
      render: (row) => `${row.rate}%`,
    },
    {
      key: 'basis',
      header: 'Basis',
      render: (row) => <span className="text-[12px] text-ink-600">{row.basis}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusPill label={row.status} tone={toneForStatus(row.status)} />,
    },
    {
      key: 'settled',
      header: 'Settled',
      render: (row) =>
        row.settledAt ? (
          <DateCell value={row.settledAt} />
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
  ];

  const settlementColumns: AdminColumn<PlatformSettlementSummary>[] = [
    {
      key: 'reference',
      header: 'Reference',
      render: (row) => <span className="font-semibold text-ink-900">{row.reference ?? '—'}</span>,
    },
    {
      key: 'beneficiary',
      header: 'Beneficiary',
      render: (row) => row.beneficiaryName ?? row.beneficiaryType,
    },
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => row.agencyName,
    },
    {
      key: 'period',
      header: 'Period',
      render: (row) => (
        <span className="whitespace-nowrap text-[12px] text-ink-600">
          {new Date(row.periodStart).toLocaleDateString('en-UG')} –{' '}
          {new Date(row.periodEnd).toLocaleDateString('en-UG')}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1">
          <StatusPill label={row.status} tone={toneForStatus(row.status)} />
          {row.isUnpaid ? <StatusPill label="unpaid" tone="danger" /> : null}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      render: (row) => formatCurrency(row.totalAmount),
    },
    {
      key: 'paid',
      header: 'Paid',
      numeric: true,
      render: (row) => formatCurrency(row.paidAmount),
    },
    {
      key: 'lines',
      header: 'Lines',
      numeric: true,
      render: (row) => row.lineItemCount.toLocaleString('en-UG'),
    },
  ];

  const approvalColumns: AdminColumn<PlatformCommissionApprovalSummary>[] = [
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => row.agencyName,
    },
    {
      key: 'commission',
      header: 'Commission',
      render: (row) => <span className="text-[12px] text-ink-600">{row.commissionId}</span>,
    },
    {
      key: 'requested',
      header: 'Requested by',
      render: (row) => row.requestedBy ?? '—',
    },
    {
      key: 'waiting',
      header: 'Waiting',
      render: (row) =>
        row.decision === 'pending' ? (
          <span className={row.waitingDays > 3 ? 'font-semibold text-danger' : undefined}>
            {row.waitingDays === 0 ? 'Today' : `${row.waitingDays} days`}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'decision',
      header: 'Decision',
      render: (row) => (
        <div>
          <StatusPill label={row.decision} tone={toneForStatus(row.decision)} />
          {row.decidedBy ? (
            <span className="mt-1 block text-[12px] text-ink-500">by {row.decidedBy}</span>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Commissions"
      subtitle="What agents have earned, what is waiting for a signature, and what has actually been paid."
    >
      <div className="flex flex-col gap-8">
        <AdminNotice notice={notice} message={message} />

        <MetricGrid>
          <MetricTile
            label="Unsettled"
            value={formatCurrency(finance?.unsettled ?? 0)}
            hint="Calculated but not paid"
            tone="warning"
          />
          <MetricTile
            label="Settled"
            value={formatCurrency(finance?.settledCommissions ?? 0)}
            tone="positive"
          />
          <MetricTile
            label="Commissions"
            value={(commissions?.total ?? 0).toLocaleString('en-UG')}
          />
          <MetricTile
            label="Approvals waiting"
            value={(approvals?.total ?? 0).toLocaleString('en-UG')}
            tone={(approvals?.total ?? 0) > 0 ? 'warning' : 'neutral'}
          />
          <MetricTile
            label="Settlements unpaid"
            value={unpaid.length.toLocaleString('en-UG')}
            hint="Marked paid, but no money moved"
            tone={unpaid.length > 0 ? 'danger' : 'neutral'}
          />
        </MetricGrid>

        <section>
          <SectionHeading
            title="Commissions"
            description="Every commission calculated on the platform."
          />
          <AdminFilterBar
            search={search}
            searchPlaceholder="Search an agent or agency…"
            filters={[
              {
                name: 'status',
                label: 'Status',
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'calculated', label: 'Calculated' },
                  { value: 'pending-approval', label: 'Waiting for approval' },
                  { value: 'approved', label: 'Approved' },
                  { value: 'payable', label: 'Payable' },
                  { value: 'settled', label: 'Settled' },
                  { value: 'reversed', label: 'Reversed' },
                  { value: 'projected', label: 'Projected' },
                  { value: 'pending', label: 'Pending' },
                  { value: 'paid', label: 'Paid' },
                  { value: 'cancelled', label: 'Cancelled' },
                ],
              },
            ]}
          />
          {commissions ? (
            <>
              <div className="mt-4">
                <AdminTable
                  columns={commissionColumns}
                  rows={commissions.rows}
                  rowKey={(row) => row.id}
                  emptyMessage="No commission matches that filter."
                />
              </div>
              <AdminPager
                page={commissions.page}
                pageCount={commissions.pageCount}
                total={commissions.total}
                pageSize={commissions.pageSize}
                basePath="/admin/commissions"
                query={{ status, search }}
              />
            </>
          ) : (
            <AdminUnreachable what="The commission list" />
          )}
        </section>

        <section>
          <SectionHeading
            title="Settlements"
            description="The statements that move the money. A settlement marked paid with no payment against it is a promise nobody kept."
          />
          {settlements ? (
            <AdminTable
              columns={settlementColumns}
              rows={settlements.rows}
              rowKey={(row) => row.id}
              emptyMessage="No settlement matches that search."
            />
          ) : (
            <AdminUnreachable what="The settlement list" />
          )}
        </section>

        <section>
          <SectionHeading
            title="Approvals waiting"
            description="Commissions that need somebody to say yes."
          />
          <AdminFilterBar
            search={search}
            searchPlaceholder="Search an agency…"
            filters={[
              {
                name: 'decision',
                label: 'Decision',
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'pending', label: 'Waiting' },
                  { value: 'approved', label: 'Approved' },
                  { value: 'rejected', label: 'Rejected' },
                ],
              },
            ]}
          />
          {approvals ? (
            <div className="mt-4">
              <AdminTable
                columns={approvalColumns}
                rows={approvals.rows}
                rowKey={(row) => row.id}
                emptyMessage="No approval matches that filter."
              />
            </div>
          ) : (
            <AdminUnreachable what="The approval queue" />
          )}
        </section>
      </div>
    </AdminFrame>
  );
}
