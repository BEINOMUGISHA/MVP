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
  DetailList,
  MetricGrid,
  MetricTile,
  SectionHeading,
  StatusPill,
  toneForStatus,
  type AdminColumn,
} from '@/components/admin/admin-ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getPlatformContext } from '@/lib/data/platform-context';
import {
  listPlatformDisputes,
  type PlatformDisputeSummary,
} from '@/lib/data/platform-admin-repository';

import { openDisputeAction, updateDisputeAction } from '../actions';

export const metadata: Metadata = {
  title: 'Disputes — Platform administration',
  description: 'The cases the platform is adjudicating between two parties.',
};

/** The statuses a case can be in. */
const STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'under-review', label: 'Under review' },
  { value: 'awaiting-respondent', label: 'Awaiting the respondent' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'rejected', label: 'Rejected' },
] as const;

/** How a case can end. */
const RESOLUTIONS = [
  { value: 'refund-issued', label: 'Refund issued' },
  { value: 'refund-declined', label: 'Refund declined' },
  { value: 'listing-actioned', label: 'Listing actioned' },
  { value: 'listing-upheld', label: 'Listing upheld' },
  { value: 'payment-corrected', label: 'Payment corrected' },
  { value: 'no-action', label: 'No action' },
  { value: 'escalated', label: 'Escalated' },
] as const;

/**
 * The disputes the platform is adjudicating.
 *
 * A dispute is the platform's own record of a case between two parties. It
 * carries its own copy of the complainant's account rather than a pointer
 * into an agency's tables, so that the case still makes sense when the
 * agency has moved on.
 */
export default async function AdminDisputesPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    kind?: string;
    search?: string;
    page?: string;
    notice?: string;
    message?: string;
  }>;
}) {
  const context = await getPlatformContext();
  const { status, kind, search, page, notice, message } = await searchParams;

  const disputes = await listPlatformDisputes({
    status: status ?? 'all',
    kind: kind ?? 'all',
    search: search || undefined,
    page: page ? Number(page) : undefined,
  });

  const open = disputes?.rows.filter(
    (row) => row.status !== 'resolved' && row.status !== 'rejected',
  );
  const overdue = open?.filter((row) => row.isOverdue) ?? [];
  const atStake = disputes?.rows.reduce((total, row) => total + (row.amountAtStake ?? 0), 0) ?? 0;
  const focused = open?.[0];

  const columns: AdminColumn<PlatformDisputeSummary>[] = [
    {
      key: 'case',
      header: 'Case',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.subject}</p>
          <p className="text-[12px] text-ink-500">{row.kind}</p>
        </div>
      ),
    },
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => row.agencyName,
    },
    {
      key: 'raised',
      header: 'Raised by',
      render: (row) => row.raisedBy ?? '—',
    },
    {
      key: 'stake',
      header: 'At stake',
      numeric: true,
      render: (row) => (row.amountAtStake === undefined ? '—' : formatCurrency(row.amountAtStake)),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusPill label={row.status} tone={toneForStatus(row.status)} />,
    },
    {
      key: 'due',
      header: 'Respondent due',
      render: (row) =>
        row.respondentResponseDueAt === undefined ? (
          <span className="text-ink-400">—</span>
        ) : (
          <div>
            <DateCell value={row.respondentResponseDueAt} />
            {row.isOverdue ? <StatusPill className="mt-1" label="overdue" tone="danger" /> : null}
          </div>
        ),
    },
    {
      key: 'activity',
      header: 'Last activity',
      render: (row) => <DateCell value={row.lastActivityAt} />,
    },
    {
      key: 'action',
      header: 'Move it on',
      render: (row) => (
        <form action={updateDisputeAction} className="flex flex-col gap-2">
          <input type="hidden" name="disputeId" value={row.id} />
          <input type="hidden" name="back" value="/admin/disputes" />
          <select
            name="status"
            defaultValue={row.status}
            className="h-8 rounded-lg border border-ink-200 bg-white px-2 text-[12px] outline-none focus:border-emerald-600"
          >
            {STATUSES.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
          <select
            name="resolution"
            defaultValue=""
            className="h-8 rounded-lg border border-ink-200 bg-white px-2 text-[12px] outline-none focus:border-emerald-600"
          >
            <option value="">How it ended (if closing)</option>
            {RESOLUTIONS.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            name="note"
            placeholder="Note (optional)"
            className="h-8 w-56 rounded-lg border border-ink-200 px-2 text-[12px] outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            className="w-56 rounded-lg border border-ink-200 px-2.5 py-1.5 text-[12px] font-semibold text-ink-700 transition-colors hover:border-emerald-600 hover:text-emerald-900"
          >
            Update case
          </button>
          <p className="text-[11px] text-ink-400">Closing a case needs a way it ended.</p>
        </form>
      ),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Disputes"
      subtitle="The cases the platform is adjudicating. A case that is closed without saying how it ended teaches nobody anything."
    >
      <div className="flex flex-col gap-8">
        <AdminNotice notice={notice} message={message} />

        <MetricGrid>
          <MetricTile
            label="Open cases"
            value={(open?.length ?? 0).toLocaleString('en-UG')}
            tone={(open?.length ?? 0) > 0 ? 'warning' : 'neutral'}
          />
          <MetricTile
            label="Overdue"
            value={overdue.length.toLocaleString('en-UG')}
            hint="The respondent has run out of time"
            tone={overdue.length > 0 ? 'danger' : 'neutral'}
          />
          <MetricTile label="Amount at stake" value={formatCurrency(atStake)} />
          <MetricTile label="All cases" value={(disputes?.total ?? 0).toLocaleString('en-UG')} />
        </MetricGrid>

        {focused ? (
          <section>
            <SectionHeading
              title="The case being worked on"
              description="The open case that has been waiting longest."
            />
            <Card>
              <CardHeader>
                <CardTitle>{focused.subject}</CardTitle>
              </CardHeader>
              <CardContent>
                <DetailList
                  items={[
                    { label: 'Kind', value: focused.kind },
                    { label: 'Agency', value: focused.agencyName },
                    { label: 'Raised by', value: focused.raisedBy ?? '—' },
                    { label: 'Assigned to', value: focused.assignedTo ?? '—' },
                    { label: 'What they are asking for', value: focused.requestedOutcome },
                    { label: 'What they say happened', value: focused.description },
                    {
                      label: 'The record it is about',
                      value: focused.relatedType
                        ? `${focused.relatedType} ${focused.relatedId ?? ''}`
                        : '—',
                    },
                    {
                      label: 'Amount at stake',
                      value:
                        focused.amountAtStake === undefined
                          ? '—'
                          : formatCurrency(focused.amountAtStake),
                    },
                    {
                      label: 'Respondent must answer by',
                      value: focused.respondentResponseDueAt
                        ? new Date(focused.respondentResponseDueAt).toLocaleDateString('en-UG')
                        : '—',
                    },
                    { label: 'Resolution note', value: focused.resolutionNote ?? '—' },
                    { label: 'How it ended', value: focused.resolution ?? 'Not yet' },
                  ]}
                />
              </CardContent>
            </Card>
          </section>
        ) : null}

        <section>
          <SectionHeading
            title="All cases"
            description="Open cases first, and within them the ones closest to their deadline."
          />
          <AdminFilterBar
            search={search}
            searchPlaceholder="Search a case, agency or complainant…"
            filters={[
              {
                name: 'status',
                label: 'Status',
                options: STATUSES.map((entry) => ({ value: entry.value, label: entry.label })),
              },
              {
                name: 'kind',
                label: 'Kind',
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'payment', label: 'Payment' },
                  { value: 'refund', label: 'Refund' },
                  { value: 'listing', label: 'Listing' },
                  { value: 'viewing', label: 'Viewing' },
                  { value: 'tenancy', label: 'Tenancy' },
                  { value: 'commission', label: 'Commission' },
                  { value: 'account', label: 'Account' },
                  { value: 'other', label: 'Other' },
                ],
              },
            ]}
          />

          {disputes ? (
            <>
              <div className="mt-4">
                <AdminTable
                  columns={columns}
                  rows={disputes.rows}
                  rowKey={(row) => row.id}
                  emptyMessage="No case matches that filter."
                  emptyHint="Cases appear here when a dispute is raised."
                />
              </div>
              <AdminPager
                page={disputes.page}
                pageCount={disputes.pageCount}
                total={disputes.total}
                pageSize={disputes.pageSize}
                basePath="/admin/disputes"
                query={{ status, kind, search }}
              />
            </>
          ) : (
            <AdminUnreachable what="The dispute list" />
          )}
        </section>

        <section>
          <SectionHeading
            title="Open a case"
            description="The platform can open a case itself. A chargeback and a charge the platform has already refunded are the same problem seen from different ends."
          />
          <Card>
            <CardContent>
              <form action={openDisputeAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="back" value="/admin/disputes" />
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Agency
                  </span>
                  <input
                    type="text"
                    name="agencyId"
                    required
                    className="h-9 rounded-lg border border-ink-200 px-3 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Kind
                  </span>
                  <select
                    name="kind"
                    defaultValue="payment"
                    className="h-9 rounded-lg border border-ink-200 bg-white px-3 text-[13px] outline-none focus:border-emerald-600"
                  >
                    <option value="payment">Payment</option>
                    <option value="refund">Refund</option>
                    <option value="listing">Listing</option>
                    <option value="viewing">Viewing</option>
                    <option value="tenancy">Tenancy</option>
                    <option value="commission">Commission</option>
                    <option value="account">Account</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Subject
                  </span>
                  <input
                    type="text"
                    name="subject"
                    required
                    className="h-9 rounded-lg border border-ink-200 px-3 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    What happened
                  </span>
                  <textarea
                    name="description"
                    rows={3}
                    required
                    className="rounded-lg border border-ink-200 px-3 py-2 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    What is being asked for
                  </span>
                  <textarea
                    name="requestedOutcome"
                    rows={2}
                    required
                    className="rounded-lg border border-ink-200 px-3 py-2 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Amount at stake
                  </span>
                  <input
                    type="number"
                    name="amountAtStake"
                    min={0}
                    className="h-9 rounded-lg border border-ink-200 px-3 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Record type
                  </span>
                  <input
                    type="text"
                    name="relatedType"
                    placeholder="paymentTransaction"
                    className="h-9 rounded-lg border border-ink-200 px-3 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Record id
                  </span>
                  <input
                    type="text"
                    name="relatedId"
                    className="h-9 rounded-lg border border-ink-200 px-3 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="h-9 rounded-lg bg-emerald-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-800"
                  >
                    Open the case
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </section>
      </div>
    </AdminFrame>
  );
}
