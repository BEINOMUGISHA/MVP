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
  listPlatformApprovals,
  type PlatformApprovalSummary,
} from '@/lib/data/platform-admin-repository';

import { decideAgencyApprovalAction } from '../actions';

export const metadata: Metadata = {
  title: 'Approvals — Platform administration',
  description: 'The agencies waiting to be let onto the platform.',
};

/**
 * The approvals queue.
 *
 * An agency is the tenant boundary, so this is the platform's first real
 * decision about a business it has never met. The queue is sorted by the
 * backend so that the request that has waited longest comes first: an agency
 * waiting a week is an agency that has given up.
 */
export default async function AdminApprovalsPage({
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

  const [approvals, counts] = await Promise.all([
    listPlatformApprovals({
      status: status ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
    getApprovalCounts(),
  ]);

  const columns: AdminColumn<PlatformApprovalSummary>[] = [
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.agencyName}</p>
          <p className="text-[12px] text-ink-500">{row.contactEmail}</p>
          <p className="text-[12px] text-ink-500">{row.contactPhone}</p>
        </div>
      ),
    },
    {
      key: 'registration',
      header: 'Registration',
      render: (row) => (
        <div>
          <p>{row.registrationNumber}</p>
          <p className="text-[12px] text-ink-500">Submitted by {row.submittedBy}</p>
        </div>
      ),
    },
    {
      key: 'documents',
      header: 'Documents',
      render: (row) => (
        <div className="flex flex-col gap-1 text-[12px]">
          <a
            href={row.registrationDocumentUrl}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-emerald-800 underline"
          >
            Registration
          </a>
          <a
            href={row.taxDocumentUrl}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-emerald-800 underline"
          >
            Tax certificate
          </a>
          <a
            href={row.idDocumentUrl}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-emerald-800 underline"
          >
            Director&apos;s ID
          </a>
        </div>
      ),
    },
    {
      key: 'submitted',
      header: 'Submitted',
      render: (row) => (
        <div>
          <DateCell value={row.submittedAt ?? row.createdAt} />
          <p className="mt-1 text-[12px] text-ink-500">
            {row.waitingDays === 0 ? 'Today' : `${row.waitingDays} days waiting`}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div>
          <StatusPill label={row.status} tone={toneForStatus(row.status)} />
          {row.status === 'rejected' && row.reviewNotes ? (
            <p className="mt-1 max-w-[220px] text-[12px] text-ink-500">{row.reviewNotes}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'decision',
      header: 'Decision',
      render: (row) =>
        !context.isSuperAdmin ? (
          <span className="text-[12px] text-ink-500">Super admin only</span>
        ) : row.status !== 'pending' ? (
          <span className="text-[12px] text-ink-500">
            {row.reviewedBy ? `Decided by ${row.reviewedBy}` : 'Decided'}
          </span>
        ) : (
          <form action={decideAgencyApprovalAction} className="flex flex-col gap-2">
            <input type="hidden" name="verificationId" value={row.id} />
            <input type="hidden" name="back" value="/admin/approvals" />
            <textarea
              name="reviewNotes"
              aria-label="Your review notes"
              rows={2}
              required
              placeholder="What you found, and what to change if you are turning it down."
              className="w-64 rounded-lg border border-ink-200 px-2 py-1.5 text-[12px] outline-none focus:border-emerald-600"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                name="decision"
                value="approved"
                className="rounded-lg bg-emerald-900 px-2.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800"
              >
                Approve
              </button>
              <button
                type="submit"
                name="decision"
                value="rejected"
                className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-[12px] font-semibold text-danger transition-colors hover:bg-danger/20"
              >
                Turn down
              </button>
            </div>
          </form>
        ),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Agency approvals"
      subtitle="The agencies waiting to be let onto the platform. Write a note with every decision — it is the only way the agency finds out what to change."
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
            <MetricTile
              label="Waiting"
              value={counts.pending.toLocaleString('en-UG')}
              hint="Applications to review"
              tone={counts.pending > 0 ? 'warning' : 'neutral'}
            />
            <MetricTile
              label="Approved"
              value={counts.approved.toLocaleString('en-UG')}
              tone="positive"
            />
            <MetricTile
              label="Turned down"
              value={counts.rejected.toLocaleString('en-UG')}
              tone={counts.rejected > 0 ? 'danger' : 'neutral'}
            />
            <MetricTile label="Never applied" value={counts.unsubmitted.toLocaleString('en-UG')} />
            <MetricTile label="Agencies" value={counts.total.toLocaleString('en-UG')} />
          </MetricGrid>
        ) : null}

        <AdminFilterBar
          search={search}
          searchPlaceholder="Search an agency or registration number…"
          filters={[
            {
              name: 'status',
              label: 'Status',
              options: [
                { value: 'all', label: 'All' },
                { value: 'pending', label: 'Waiting' },
                { value: 'approved', label: 'Approved' },
                { value: 'rejected', label: 'Turned down' },
              ],
            },
          ]}
        />

        {approvals ? (
          <>
            <AdminTable
              columns={columns}
              rows={approvals.rows}
              rowKey={(row) => row.id}
              emptyMessage="No request matches that filter."
              emptyHint="When an agency applies to join, it appears here."
            />
            <AdminPager
              page={approvals.page}
              pageCount={approvals.pageCount}
              total={approvals.total}
              pageSize={approvals.pageSize}
              basePath="/admin/approvals"
              query={{ status, search }}
            />
          </>
        ) : (
          <Card>
            <CardContent>
              <p className="text-[13px] text-ink-500">
                The platform backend is not reachable, or this account may not read the approvals
                queue.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </AdminFrame>
  );
}
