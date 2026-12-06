import type { SecurityControlArea, SecurityFinding } from '@webinfo-net/shared';
import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import {
  AdminNotice,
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
import { getSecurityPosture } from '@/lib/data/platform-admin-repository';

export const metadata: Metadata = {
  title: 'Security — Platform administration',
  description: 'The security audit, run against the live data rather than a description of it.',
};

/** The readable name of each control area. */
const CONTROL_LABELS: Record<SecurityControlArea, string> = {
  authentication: 'Authentication',
  authorization: 'Authorization',
  'tenant-isolation': 'Tenant isolation',
  'payment-integrity': 'Payment integrity',
  'viewing-credit-integrity': 'Viewing-credit integrity',
  'document-access': 'Document access',
  'api-security': 'API security',
  'input-validation': 'Input validation',
  'rate-limiting': 'Rate limiting',
  'sensitive-information': 'Sensitive information',
  'audit-logging': 'Audit logging',
};

/**
 * The security posture of the platform.
 *
 * The audit runs against the live data rather than against a document
 * describing the live data, so every finding carries the numbers that
 * produced it. A warning is survivable; a failure in an area that touches
 * money, access or the tenant boundary is not, and the release decision
 * treats the two differently.
 */
export default async function AdminSecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; message?: string }>;
}) {
  const context = await getPlatformContext();
  const { notice, message } = await searchParams;

  const posture = await getSecurityPosture();

  const controlColumns: AdminColumn<NonNullable<typeof posture>['controls'][number]>[] = [
    {
      key: 'area',
      header: 'Control area',
      render: (row) => (
        <p className="font-semibold text-ink-900">{CONTROL_LABELS[row.area] ?? row.area}</p>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusPill label={row.status} tone={toneForStatus(row.status)} />,
    },
    {
      key: 'summary',
      header: 'What the rule found',
      render: (row) => (
        <span className="block max-w-[420px] text-[12px] text-ink-600">{row.summary}</span>
      ),
    },
    {
      key: 'findings',
      header: 'Findings',
      numeric: true,
      render: (row) => row.findingCount.toLocaleString('en-UG'),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Security"
      subtitle="The audit, run against the live data. A warning is survivable; a failure in money, access or the tenant boundary is not."
    >
      <div className="flex flex-col gap-8">
        <AdminNotice notice={notice} message={message} />

        {!posture ? (
          <AdminUnreachable what="The security posture" />
        ) : (
          <>
            <Card
              className={
                posture.status === 'fail'
                  ? 'border-danger/40 bg-danger/5'
                  : posture.status === 'warn'
                    ? 'border-warning/40 bg-warning/10'
                    : 'border-emerald-200 bg-emerald-50/60'
              }
            >
              <CardHeader>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                  Overall posture
                </p>
                <CardTitle>
                  {posture.status === 'fail'
                    ? 'The platform is not sound'
                    : posture.status === 'warn'
                      ? 'The platform is sound, with warnings'
                      : 'The platform is sound'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center gap-3">
                  <StatusPill
                    label={posture.readyForRelease ? 'Ready to release' : 'Not ready to release'}
                    tone={posture.readyForRelease ? 'positive' : 'danger'}
                  />
                  <span className="text-[12px] text-ink-500">
                    Assessed <DateCell value={posture.assessedAt} />
                  </span>
                </div>

                {posture.blockers.length > 0 ? (
                  <div className="mt-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                      What is holding it back
                    </p>
                    <ul className="mt-2 flex flex-col gap-1.5">
                      {posture.blockers.map((blocker) => (
                        <li key={blocker} className="text-[13px] font-semibold text-danger">
                          {blocker}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <section>
              <SectionHeading
                title="Findings by severity"
                description="The most serious findings come first."
              />
              <MetricGrid>
                <MetricTile
                  label="Critical"
                  value={posture.counts.critical.toLocaleString('en-UG')}
                  tone={posture.counts.critical > 0 ? 'danger' : 'neutral'}
                />
                <MetricTile
                  label="High"
                  value={posture.counts.high.toLocaleString('en-UG')}
                  tone={posture.counts.high > 0 ? 'danger' : 'neutral'}
                />
                <MetricTile
                  label="Medium"
                  value={posture.counts.medium.toLocaleString('en-UG')}
                  tone={posture.counts.medium > 0 ? 'warning' : 'neutral'}
                />
                <MetricTile label="Low" value={posture.counts.low.toLocaleString('en-UG')} />
                <MetricTile
                  label="Informational"
                  value={posture.counts.info.toLocaleString('en-UG')}
                />
              </MetricGrid>
            </section>

            <section>
              <SectionHeading
                title="Control areas"
                description="Each area is answered by a rule that looks at what the system actually contains."
              />
              <AdminTable
                columns={controlColumns}
                rows={posture.controls}
                rowKey={(row) => row.area}
                emptyMessage="The audit produced no control areas."
              />
            </section>

            <section>
              <SectionHeading
                title="Findings"
                description="Every finding, with the numbers behind it."
              />
              {posture.findings.length === 0 ? (
                <Card>
                  <CardContent>
                    <p className="text-[13px] text-ink-600">Nothing to report.</p>
                  </CardContent>
                </Card>
              ) : (
                <ul className="flex flex-col gap-4">
                  {posture.findings.map((finding) => (
                    <FindingCard key={finding.id} finding={finding} />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </AdminFrame>
  );
}

/** One finding, with its evidence. */
function FindingCard({ finding }: { finding: SecurityFinding }) {
  const evidence = Object.entries(finding.evidence ?? {});

  return (
    <li>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill label={finding.severity} tone={toneForStatus(finding.severity)} />
            <StatusPill label={finding.status} tone={toneForStatus(finding.status)} />
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
              {CONTROL_LABELS[finding.area] ?? finding.area}
            </span>
          </div>
          <CardTitle className="mt-2 text-h5">{finding.title}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-[13px] text-ink-700">{finding.detail}</p>

          {evidence.length > 0 ? (
            <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {evidence.map(([key, value]) => (
                <div key={key}>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    {key}
                  </dt>
                  <dd className="mt-1 break-words text-[13px] text-ink-800">
                    {Array.isArray(value) ? value.join(', ') : String(value)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          {finding.recommendation ? (
            <p className="mt-4 rounded-xl bg-ink-50 px-4 py-3 text-[13px] text-ink-700">
              <span className="font-semibold text-ink-900">What to do: </span>
              {finding.recommendation}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </li>
  );
}
