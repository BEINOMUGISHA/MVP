import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import {
  AdminFilterBar,
  AdminPager,
  AdminTable,
  DateCell,
  MetricGrid,
  MetricTile,
  StatusPill,
  toneForStatus,
  type AdminColumn,
} from '@/components/admin/admin-ui';
import { Card, CardContent } from '@/components/ui/card';
import { getPlatformContext } from '@/lib/data/platform-context';
import {
  getApprovalCounts,
  listPlatformAgencies,
  type PlatformAgencySummary,
} from '@/lib/data/platform-admin-repository';

import { setAgencyActiveAction } from '../actions';

export const metadata: Metadata = {
  title: 'Agencies — Platform administration',
  description: 'Every agency on the platform, where it stands and what it is subscribed to.',
};

/**
 * Every agency on the platform.
 *
 * This is the map of the platform: how many agencies there are, which of
 * them are working, and which have been approved but never subscribed.
 */
export default async function AdminAgenciesPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    active?: string;
    search?: string;
    page?: string;
    notice?: string;
    message?: string;
  }>;
}) {
  const context = await getPlatformContext();
  const { status, active, search, page, notice, message } = await searchParams;

  const [agencies, counts] = await Promise.all([
    listPlatformAgencies({
      status: status ?? 'all',
      active: active ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
    getApprovalCounts(),
  ]);

  const columns: AdminColumn<PlatformAgencySummary>[] = [
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.name}</p>
          <p className="text-[12px] text-ink-500">{row.slug}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (row) => (
        <div>
          <p>{row.contactEmail}</p>
          <p className="text-[12px] text-ink-500">{row.contactPhone}</p>
        </div>
      ),
    },
    {
      key: 'approval',
      header: 'Approval',
      render: (row) => (
        <div>
          <StatusPill label={row.approvalStatus} tone={toneForStatus(row.approvalStatus)} />
          {row.registrationNumber ? (
            <p className="mt-1 text-[12px] text-ink-500">{row.registrationNumber}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'subscription',
      header: 'Subscription',
      render: (row) =>
        row.subscriptionStatus ? (
          <div>
            <p>{row.subscriptionPlan ?? '—'}</p>
            <StatusPill
              className="mt-1"
              label={row.subscriptionStatus}
              tone={toneForStatus(row.subscriptionStatus)}
            />
          </div>
        ) : (
          <span className="text-ink-400">None</span>
        ),
    },
    {
      key: 'members',
      header: 'Members',
      numeric: true,
      render: (row) => row.memberCount.toLocaleString('en-UG'),
    },
    {
      key: 'active',
      header: 'State',
      render: (row) => (
        <StatusPill
          label={row.isActive ? 'active' : 'switched off'}
          tone={row.isActive ? 'positive' : 'danger'}
        />
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      render: (row) => <DateCell value={row.createdAt} />,
    },
    {
      key: 'actions',
      header: 'Action',
      render: (row) => (
        <form action={setAgencyActiveAction} className="flex items-center gap-2">
          <input type="hidden" name="agencyId" value={row.id} />
          <input type="hidden" name="isActive" value={row.isActive ? 'false' : 'true'} />
          <input type="hidden" name="back" value="/admin/agencies" />
          <input
            type="text"
            name="reason"
            placeholder="Reason (optional)"
            aria-label="Reason for changing the agency's status"
            className="h-8 w-32 rounded-lg border border-ink-200 px-2 text-[12px] outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            className="whitespace-nowrap rounded-lg border border-ink-200 px-2.5 py-1.5 text-[12px] font-semibold text-ink-700 transition-colors hover:border-emerald-600 hover:text-emerald-900"
          >
            {row.isActive ? 'Switch off' : 'Switch on'}
          </button>
        </form>
      ),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Agencies"
      subtitle="Every business that has joined the platform, and where it stands."
    >
      <div className="flex flex-col gap-6">
        {notice && message ? (
          <Card
            className={
              notice === 'ok'
                ? 'border-emerald-200 bg-emerald-50/60'
                : 'border-danger/40 bg-danger/5'
            }
          >
            <CardContent>
              <p
                className={
                  notice === 'ok'
                    ? 'text-[13px] font-semibold text-emerald-900'
                    : 'text-[13px] font-semibold text-danger'
                }
              >
                {message}
              </p>
            </CardContent>
          </Card>
        ) : null}

        {counts ? (
          <MetricGrid>
            <MetricTile label="Agencies" value={counts.total.toLocaleString('en-UG')} />
            <MetricTile
              label="Approved"
              value={counts.approved.toLocaleString('en-UG')}
              tone="positive"
            />
            <MetricTile
              label="Waiting"
              value={counts.pending.toLocaleString('en-UG')}
              hint="Applications to review"
              tone={counts.pending > 0 ? 'warning' : 'neutral'}
            />
            <MetricTile
              label="Turned down"
              value={counts.rejected.toLocaleString('en-UG')}
              tone={counts.rejected > 0 ? 'danger' : 'neutral'}
            />
            <MetricTile label="Not applied" value={counts.unsubmitted.toLocaleString('en-UG')} />
          </MetricGrid>
        ) : null}

        <AdminFilterBar
          search={search}
          searchPlaceholder="Search an agency…"
          filters={[
            {
              name: 'status',
              label: 'Approval',
              options: [
                { value: 'all', label: 'All' },
                { value: 'pending', label: 'Pending' },
                { value: 'approved', label: 'Approved' },
                { value: 'rejected', label: 'Turned down' },
                { value: 'unsubmitted', label: 'Not applied' },
              ],
            },
            {
              name: 'active',
              label: 'State',
              options: [
                { value: 'all', label: 'All' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Switched off' },
              ],
            },
          ]}
        />

        {agencies ? (
          <>
            <AdminTable
              columns={columns}
              rows={agencies.rows}
              rowKey={(row) => row.id}
              emptyMessage="No agency matches that filter."
              emptyHint="Try a different search, or clear the filters."
            />
            <AdminPager
              page={agencies.page}
              pageCount={agencies.pageCount}
              total={agencies.total}
              pageSize={agencies.pageSize}
              basePath="/admin/agencies"
              query={{ status, active, search }}
            />
          </>
        ) : (
          <Card>
            <CardContent>
              <p className="text-[13px] text-ink-500">
                The platform backend is not reachable, or this account may not read the agency list.
                Sign in as platform staff to see it.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </AdminFrame>
  );
}
