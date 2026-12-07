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
  getUserCounts,
  listAgentVerifications,
  type PlatformAgentSummary,
} from '@/lib/data/platform-admin-repository';

import { decideAgentVerificationAction } from '../actions';

export const metadata: Metadata = {
  title: 'Agent verification — Platform administration',
  description: 'The agents waiting to have their identity checked by the platform.',
};

/**
 * Agent verification.
 *
 * The agency has already confirmed who its agents are. What the platform
 * adds is the check that the identity document belongs to the person — the
 * thing that makes an agency trustworthy to a landlord handing over keys.
 */
export default async function AdminAgentsPage({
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

  const [agents, counts] = await Promise.all([
    listAgentVerifications({
      status: status ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
    getUserCounts(),
  ]);

  const columns: AdminColumn<PlatformAgentSummary>[] = [
    {
      key: 'agent',
      header: 'Agent',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.fullName}</p>
          <p className="text-[12px] text-ink-500">{row.email}</p>
          {row.specialisations?.length ? (
            <p className="text-[12px] text-ink-500">{row.specialisations.join(', ')}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (row) => row.phone,
    },
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => (
        <div>
          <p>{row.agencyName}</p>
          {row.title ? <p className="text-[12px] text-ink-500">{row.title}</p> : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Identity',
      render: (row) => <StatusPill label={row.kycStatus} tone={toneForStatus(row.kycStatus)} />,
    },
    {
      key: 'suspended',
      header: 'Account',
      render: (row) =>
        row.isSuspended ? (
          <StatusPill label="suspended" tone="danger" />
        ) : (
          <StatusPill label="active" tone="positive" />
        ),
    },
    {
      key: 'last-login',
      header: 'Last sign-in',
      render: (row) =>
        row.lastLoginAt ? (
          <DateCell value={row.lastLoginAt} />
        ) : (
          <span className="text-ink-400">Never</span>
        ),
    },
    {
      key: 'decision',
      header: 'Decision',
      render: (row) =>
        row.kycStatus !== 'pending' ? (
          <span className="text-[12px] text-ink-500">Decided</span>
        ) : (
          <form action={decideAgentVerificationAction} className="flex flex-col gap-2">
            <input type="hidden" name="userId" value={row.id} />
            <input type="hidden" name="back" value="/admin/agents" />
            <textarea
              name="notes"
              aria-label="What you checked"
              rows={2}
              placeholder="What you checked."
              className="w-56 rounded-lg border border-ink-200 px-2 py-1.5 text-[12px] outline-none focus:border-emerald-600"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                name="decision"
                value="verified"
                className="rounded-lg bg-emerald-900 px-2.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800"
              >
                Verify
              </button>
              <button
                type="submit"
                name="decision"
                value="rejected"
                className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-[12px] font-semibold text-danger transition-colors hover:bg-danger/20"
              >
                Reject
              </button>
            </div>
          </form>
        ),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Agent verification"
      subtitle="The agents whose identity the platform checks. An agency's own confirmation is not the same as the platform's."
    >
      <div className="flex flex-col gap-6">
        <AdminNotice notice={notice} message={message} />

        {counts ? (
          <MetricGrid>
            <MetricTile label="Accounts" value={counts.total.toLocaleString('en-UG')} />
            <MetricTile
              label="Identity checks waiting"
              value={counts.pending.toLocaleString('en-UG')}
              tone={counts.pending > 0 ? 'warning' : 'neutral'}
            />
            <MetricTile
              label="Unverified"
              value={counts.unverified.toLocaleString('en-UG')}
              hint="Nobody has confirmed these"
            />
            <MetricTile
              label="Locked out"
              value={counts.locked.toLocaleString('en-UG')}
              hint="Too many failed sign-ins"
              tone={counts.locked > 0 ? 'warning' : 'neutral'}
            />
            <MetricTile
              label="Suspended"
              value={counts.suspended.toLocaleString('en-UG')}
              tone={counts.suspended > 0 ? 'danger' : 'neutral'}
            />
          </MetricGrid>
        ) : null}

        <AdminFilterBar
          search={search}
          searchPlaceholder="Search an agent or agency…"
          filters={[
            {
              name: 'status',
              label: 'Identity',
              options: [
                { value: 'all', label: 'All' },
                { value: 'pending', label: 'Waiting' },
                { value: 'verified', label: 'Verified' },
                { value: 'unverified', label: 'Unverified' },
                { value: 'rejected', label: 'Rejected' },
              ],
            },
          ]}
        />

        {agents ? (
          <>
            <AdminTable
              columns={columns}
              rows={agents.rows}
              rowKey={(row) => row.id}
              emptyMessage="No agent matches that filter."
              emptyHint="Agents appear here once their agency has added them."
            />
            <AdminPager
              page={agents.page}
              pageCount={agents.pageCount}
              total={agents.total}
              pageSize={agents.pageSize}
              basePath="/admin/agents"
              query={{ status, search }}
            />
          </>
        ) : (
          <AdminUnreachable what="The agent verification queue" />
        )}
      </div>
    </AdminFrame>
  );
}
