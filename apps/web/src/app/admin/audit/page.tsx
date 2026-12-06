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
  listPlatformAuditActions,
  listPlatformAuditLogs,
  type PlatformAuditEntry,
} from '@/lib/data/platform-admin-repository';

export const metadata: Metadata = {
  title: 'Audit log — Platform administration',
  description: 'Every consequential action the platform has recorded, and who took it.',
};

/**
 * The audit trail.
 *
 * The rows are append-only: nothing in the codebase edits or deletes one, and
 * no function here can either. A refused attempt is recorded too, because a
 * pattern of refusals is what tells an operator that something is wrong.
 */
export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{
    action?: string;
    entityType?: string;
    outcome?: string;
    search?: string;
    page?: string;
    notice?: string;
    message?: string;
  }>;
}) {
  const context = await getPlatformContext();
  const { action, entityType, outcome, search, page, notice, message } = await searchParams;

  const [logs, actions] = await Promise.all([
    listPlatformAuditLogs({
      action: action ?? 'all',
      entityType: entityType ?? 'all',
      outcome: outcome ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
    listPlatformAuditActions(),
  ]);

  const columns: AdminColumn<PlatformAuditEntry>[] = [
    {
      key: 'when',
      header: 'When',
      render: (row) => <DateCell value={row.createdAt} />,
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => <span className="text-[12px] font-semibold text-ink-800">{row.action}</span>,
    },
    {
      key: 'entity',
      header: 'Record',
      render: (row) => (
        <div>
          <p className="text-[12px] text-ink-700">{row.entityType}</p>
          <p className="text-[12px] text-ink-500">{row.entityId}</p>
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (row) => (
        <div>
          <p>{row.actorName}</p>
          {row.agencyName ? <p className="text-[12px] text-ink-500">{row.agencyName}</p> : null}
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Target',
      render: (row) => row.targetUserName ?? '—',
    },
    {
      key: 'severity',
      header: 'Severity',
      render: (row) => <StatusPill label={row.severity} tone={toneForStatus(row.severity)} />,
    },
    {
      key: 'outcome',
      header: 'Outcome',
      render: (row) => (
        <StatusPill
          label={row.outcome}
          tone={
            row.outcome === 'success' ? 'positive' : row.outcome === 'denied' ? 'warning' : 'danger'
          }
        />
      ),
    },
  ];

  const topAction = actions?.[0];

  return (
    <AdminFrame
      context={context}
      title="Audit log"
      subtitle="Every consequential action, and who took it. The trail is append-only — a refused attempt is recorded too."
    >
      <div className="flex flex-col gap-6">
        <AdminNotice notice={notice} message={message} />

        <MetricGrid>
          <MetricTile
            label="Entries"
            value={(logs?.total ?? 0).toLocaleString('en-UG')}
            hint="Matching this filter"
          />
          <MetricTile
            label="Distinct actions"
            value={(actions?.length ?? 0).toLocaleString('en-UG')}
          />
          <MetricTile
            label="Most frequent"
            value={topAction?.action ?? '—'}
            hint={topAction ? `${topAction.count.toLocaleString('en-UG')} times` : undefined}
          />
        </MetricGrid>

        <AdminFilterBar
          search={search}
          searchPlaceholder="Search an action, actor or record…"
          filters={[
            {
              name: 'action',
              label: 'Action',
              options: [
                { value: 'all', label: 'All' },
                ...(actions ?? []).map((entry) => ({
                  value: entry.action,
                  label: `${entry.action} (${entry.count})`,
                })),
              ],
            },
            {
              name: 'entityType',
              label: 'Record',
              options: [
                { value: 'all', label: 'All' },
                { value: 'agency', label: 'Agency' },
                { value: 'agencyVerification', label: 'Agency verification' },
                { value: 'user', label: 'User' },
                { value: 'property', label: 'Property' },
                { value: 'paymentTransaction', label: 'Payment' },
                { value: 'paymentRefund', label: 'Refund' },
                { value: 'dispute', label: 'Dispute' },
                { value: 'fraudSignal', label: 'Fraud signal' },
                { value: 'platformConfig', label: 'Setting' },
              ],
            },
            {
              name: 'outcome',
              label: 'Outcome',
              options: [
                { value: 'all', label: 'All' },
                { value: 'success', label: 'Succeeded' },
                { value: 'failure', label: 'Failed' },
                { value: 'denied', label: 'Refused' },
              ],
            },
          ]}
        />

        {logs ? (
          <>
            <AdminTable
              columns={columns}
              rows={logs.rows}
              rowKey={(row) => row.id}
              emptyMessage="Nothing in the trail matches that filter."
              emptyHint="Try another action, or clear the search."
            />
            <AdminPager
              page={logs.page}
              pageCount={logs.pageCount}
              total={logs.total}
              pageSize={logs.pageSize}
              basePath="/admin/audit"
              query={{ action, entityType, outcome, search }}
            />
          </>
        ) : (
          <AdminUnreachable what="The audit trail" />
        )}
      </div>
    </AdminFrame>
  );
}
