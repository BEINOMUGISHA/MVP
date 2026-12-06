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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getPlatformContext } from '@/lib/data/platform-context';
import {
  listPlatformFraudSignals,
  scanPlatformFraud,
  type PlatformFraudSignal,
} from '@/lib/data/platform-admin-repository';

import { raiseFraudSignalAction, updateFraudSignalAction } from '../actions';

export const metadata: Metadata = {
  title: 'Fraud monitoring — Platform administration',
  description:
    'The patterns worth a person looking at them, and the ones that have been looked at.',
};

/**
 * Fraud monitoring.
 *
 * A signal is not a verdict. It is a pattern that a person should look at,
 * produced by a rule that can be read and argued about. The screen keeps
 * the queue and the rules separate on purpose: the queue is what has been
 * raised, and the scan is what the rules would raise if they were run now.
 */
export default async function AdminFraudPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    severity?: string;
    kind?: string;
    search?: string;
    page?: string;
    notice?: string;
    message?: string;
  }>;
}) {
  const context = await getPlatformContext();
  const { status, severity, kind, search, page, notice, message } = await searchParams;

  const [signals, scan] = await Promise.all([
    listPlatformFraudSignals({
      status: status ?? 'all',
      severity: severity ?? 'all',
      kind: kind ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
    scanPlatformFraud(),
  ]);

  const rows = signals?.rows ?? [];
  const open = rows.filter((row) => row.status === 'open').length;
  const critical = rows.filter((row) => row.severity === 'critical').length;
  const confirmed = rows.filter((row) => row.status === 'confirmed').length;

  const columns: AdminColumn<PlatformFraudSignal>[] = [
    {
      key: 'signal',
      header: 'Signal',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.summary}</p>
          <p className="text-[12px] text-ink-500">{row.kind}</p>
        </div>
      ),
    },
    {
      key: 'severity',
      header: 'Severity',
      render: (row) => <StatusPill label={row.severity} tone={toneForStatus(row.severity)} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusPill label={row.status} tone={toneForStatus(row.status)} />,
    },
    {
      key: 'subject',
      header: 'Subject',
      render: (row) => (
        <div>
          <p>{row.agencyName ?? row.subjectUserName ?? '—'}</p>
          {row.relatedType ? <p className="text-[12px] text-ink-500">{row.relatedType}</p> : null}
        </div>
      ),
    },
    {
      key: 'seen',
      header: 'Seen',
      render: (row) => (
        <div>
          <p>{row.occurrences.toLocaleString('en-UG')} times</p>
          <DateCell value={row.lastSeenAt} />
        </div>
      ),
    },
    {
      key: 'evidence',
      header: 'Evidence',
      render: (row) => (
        <span className="block max-w-[320px] text-[12px] text-ink-600">{row.evidence}</span>
      ),
    },
    {
      key: 'assigned',
      header: 'Assigned',
      render: (row) => row.assignedToName ?? '—',
    },
    {
      key: 'action',
      header: 'Triage',
      render: (row) => (
        <form action={updateFraudSignalAction} className="flex flex-col gap-2">
          <input type="hidden" name="signalId" value={row.id} />
          <input type="hidden" name="back" value="/admin/fraud" />
          <select
            name="status"
            defaultValue={row.status}
            className="h-8 rounded-lg border border-ink-200 bg-white px-2 text-[12px] outline-none focus:border-emerald-600"
          >
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="confirmed">Confirmed</option>
            <option value="dismissed">Dismissed</option>
            <option value="resolved">Resolved</option>
          </select>
          <input
            type="text"
            name="resolutionNote"
            placeholder="What you found"
            className="h-8 w-56 rounded-lg border border-ink-200 px-2 text-[12px] outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            className="w-56 rounded-lg border border-ink-200 px-2.5 py-1.5 text-[12px] font-semibold text-ink-700 transition-colors hover:border-emerald-600 hover:text-emerald-900"
          >
            Update
          </button>
        </form>
      ),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Fraud monitoring"
      subtitle="The patterns worth a person's time. A signal is a question, not a verdict."
    >
      <div className="flex flex-col gap-8">
        <AdminNotice notice={notice} message={message} />

        <MetricGrid>
          <MetricTile
            label="Open"
            value={open.toLocaleString('en-UG')}
            hint="Waiting for a person"
            tone={open > 0 ? 'warning' : 'neutral'}
          />
          <MetricTile
            label="Critical"
            value={critical.toLocaleString('en-UG')}
            tone={critical > 0 ? 'danger' : 'neutral'}
          />
          <MetricTile label="Confirmed" value={confirmed.toLocaleString('en-UG')} tone="positive" />
          <MetricTile label="All signals" value={(signals?.total ?? 0).toLocaleString('en-UG')} />
        </MetricGrid>

        <section>
          <SectionHeading
            title="The queue"
            description="Signals that have been raised, whether by a rule or by a person."
          />
          <AdminFilterBar
            search={search}
            searchPlaceholder="Search a signal, agency or person…"
            filters={[
              {
                name: 'status',
                label: 'Status',
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'open', label: 'Open' },
                  { value: 'investigating', label: 'Investigating' },
                  { value: 'confirmed', label: 'Confirmed' },
                  { value: 'dismissed', label: 'Dismissed' },
                  { value: 'resolved', label: 'Resolved' },
                ],
              },
              {
                name: 'severity',
                label: 'Severity',
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'critical', label: 'Critical' },
                  { value: 'high', label: 'High' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'low', label: 'Low' },
                ],
              },
              {
                name: 'kind',
                label: 'Kind',
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'failed-login-burst', label: 'Failed sign-in burst' },
                  { value: 'refund-concentration', label: 'Refund concentration' },
                  { value: 'duplicate-payment', label: 'Duplicate payment' },
                  { value: 'unreconciled-settlement', label: 'Unreconciled settlement' },
                  { value: 'viewing-credit-abuse', label: 'Viewing-credit abuse' },
                  { value: 'account-multiplicity', label: 'Account multiplicity' },
                  { value: 'suspicious-document-access', label: 'Suspicious document access' },
                ],
              },
            ]}
          />
          {signals ? (
            <>
              <div className="mt-4">
                <AdminTable
                  columns={columns}
                  rows={signals.rows}
                  rowKey={(row) => row.id}
                  emptyMessage="No signal matches that filter."
                  emptyHint="The queue is empty, which is the state a healthy platform is in."
                />
              </div>
              <AdminPager
                page={signals.page}
                pageCount={signals.pageCount}
                total={signals.total}
                pageSize={signals.pageSize}
                basePath="/admin/fraud"
                query={{ status, severity, kind, search }}
              />
            </>
          ) : (
            <AdminUnreachable what="The fraud queue" />
          )}
        </section>

        <section>
          <SectionHeading
            title="What the rules found just now"
            description="The patterns the rules would raise if they were run against the live data. A scan does not raise anything — it only shows you."
          />
          {scan && scan.detected.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>{scan.detected.length} pattern(s) found</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col divide-y divide-ink-100">
                  {scan.detected.map((signal, index) => (
                    <li key={`${signal.kind}-${index}`} className="py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill label={signal.severity} tone={toneForStatus(signal.severity)} />
                        <p className="font-semibold text-ink-900">{signal.summary}</p>
                        <span className="text-[12px] text-ink-500">
                          {signal.occurrences.toLocaleString('en-UG')} time(s)
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] text-ink-600">{signal.evidence}</p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent>
                <p className="text-[13px] text-ink-600">
                  The rules found nothing. That is the expected state of a platform nobody is
                  attacking.
                </p>
              </CardContent>
            </Card>
          )}
        </section>

        <section>
          <SectionHeading
            title="Raise a signal"
            description="Some things are wrong in a way no rule can see. Put them in the queue with the evidence you have."
          />
          <Card>
            <CardContent>
              <form action={raiseFraudSignalAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="back" value="/admin/fraud" />
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Kind
                  </span>
                  <select
                    name="kind"
                    defaultValue="suspicious-document-access"
                    className="h-9 rounded-lg border border-ink-200 bg-white px-3 text-[13px] outline-none focus:border-emerald-600"
                  >
                    <option value="failed-login-burst">Failed sign-in burst</option>
                    <option value="refund-concentration">Refund concentration</option>
                    <option value="duplicate-payment">Duplicate payment</option>
                    <option value="unreconciled-settlement">Unreconciled settlement</option>
                    <option value="viewing-credit-abuse">Viewing-credit abuse</option>
                    <option value="account-multiplicity">Account multiplicity</option>
                    <option value="suspicious-document-access">Suspicious document access</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Severity
                  </span>
                  <select
                    name="severity"
                    defaultValue="medium"
                    className="h-9 rounded-lg border border-ink-200 bg-white px-3 text-[13px] outline-none focus:border-emerald-600"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Summary
                  </span>
                  <input
                    type="text"
                    name="summary"
                    required
                    className="h-9 rounded-lg border border-ink-200 px-3 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Evidence
                  </span>
                  <textarea
                    name="evidence"
                    rows={3}
                    required
                    className="rounded-lg border border-ink-200 px-3 py-2 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Agency
                  </span>
                  <input
                    type="text"
                    name="agencyId"
                    className="h-9 rounded-lg border border-ink-200 px-3 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    Person
                  </span>
                  <input
                    type="text"
                    name="subjectUserId"
                    className="h-9 rounded-lg border border-ink-200 px-3 text-[13px] outline-none focus:border-emerald-600"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="h-9 rounded-lg bg-emerald-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-800"
                  >
                    Raise the signal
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
