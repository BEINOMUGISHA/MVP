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
  type AdminColumn,
} from '@/components/admin/admin-ui';
import { getPlatformContext } from '@/lib/data/platform-context';
import {
  listLandlordVerifications,
  type PlatformLandlordSummary,
} from '@/lib/data/platform-admin-repository';

import { decideLandlordVerificationAction } from '../actions';

export const metadata: Metadata = {
  title: 'Landlord verification — Platform administration',
  description: 'The property owners whose identity and bank details the platform checks.',
};

/**
 * Landlord verification.
 *
 * A landlord is the person who owns the property and whose bank account the
 * rent goes to. Verifying one is the platform confirming that the person who
 * owns the property is known, so that the money has somewhere to go.
 */
export default async function AdminLandlordsPage({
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

  const landlords = await listLandlordVerifications({
    status: status ?? 'all',
    search: search || undefined,
    page: page ? Number(page) : undefined,
  });

  const verified = landlords?.rows.filter((row) => row.isVerified).length ?? 0;
  const total = landlords?.total ?? 0;

  const columns: AdminColumn<PlatformLandlordSummary>[] = [
    {
      key: 'landlord',
      header: 'Landlord',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.fullName}</p>
          {row.companyName ? <p className="text-[12px] text-ink-500">{row.companyName}</p> : null}
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (row) => (
        <div>
          <p>{row.email ?? '—'}</p>
          <p className="text-[12px] text-ink-500">{row.phone}</p>
        </div>
      ),
    },
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => (
        <div>
          <p>{row.agencyName}</p>
          {row.linkedUserName ? (
            <p className="text-[12px] text-ink-500">{row.linkedUserName}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'national-id',
      header: 'National ID',
      render: (row) => <span className="tabular-nums">{row.nationalIdNumber ?? '—'}</span>,
    },
    {
      key: 'tin',
      header: 'TIN',
      render: (row) => <span className="tabular-nums">{row.tinNumber ?? '—'}</span>,
    },
    {
      key: 'status',
      header: 'Verified',
      render: (row) => (
        <StatusPill
          label={row.isVerified ? 'verified' : 'unverified'}
          tone={row.isVerified ? 'positive' : 'warning'}
        />
      ),
    },
    {
      key: 'added',
      header: 'Added',
      render: (row) => <DateCell value={row.createdAt} />,
    },
    {
      key: 'decision',
      header: 'Decision',
      render: (row) =>
        context.isSuperAdmin ? (
          <form action={decideLandlordVerificationAction} className="flex flex-col gap-2">
            <input type="hidden" name="landlordId" value={row.id} />
            <input type="hidden" name="isVerified" value={row.isVerified ? 'false' : 'true'} />
            <input type="hidden" name="back" value="/admin/landlords" />
            <input
              type="text"
              name="notes"
              placeholder="What you checked (optional)"
              aria-label="What you checked"
              className="h-8 w-56 rounded-lg border border-ink-200 px-2 text-[12px] outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              className="w-56 rounded-lg border border-ink-200 px-2.5 py-1.5 text-[12px] font-semibold text-ink-700 transition-colors hover:border-emerald-600 hover:text-emerald-900"
            >
              {row.isVerified ? 'Unverify' : 'Verify'}
            </button>
          </form>
        ) : (
          <span className="text-[12px] text-ink-500">Super admin only</span>
        ),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Landlord verification"
      subtitle="The people who own the properties. Verifying one confirms who the rent will be paid to."
    >
      <div className="flex flex-col gap-6">
        <AdminNotice notice={notice} message={message} />

        <MetricGrid>
          <MetricTile label="Landlords" value={total.toLocaleString('en-UG')} />
          <MetricTile label="Verified" value={verified.toLocaleString('en-UG')} tone="positive" />
          <MetricTile
            label="Unverified"
            value={(total - verified).toLocaleString('en-UG')}
            tone={total - verified > 0 ? 'warning' : 'neutral'}
          />
        </MetricGrid>

        <AdminFilterBar
          search={search}
          searchPlaceholder="Search a landlord, company or agency…"
          filters={[
            {
              name: 'status',
              label: 'Verified',
              options: [
                { value: 'all', label: 'All' },
                { value: 'verified', label: 'Verified' },
                { value: 'unverified', label: 'Unverified' },
              ],
            },
          ]}
        />

        {landlords ? (
          <>
            <AdminTable
              columns={columns}
              rows={landlords.rows}
              rowKey={(row) => row.id}
              emptyMessage="No landlord matches that filter."
              emptyHint="Landlords are added by the agency that manages the property."
            />
            <AdminPager
              page={landlords.page}
              pageCount={landlords.pageCount}
              total={landlords.total}
              pageSize={landlords.pageSize}
              basePath="/admin/landlords"
              query={{ status, search }}
            />
          </>
        ) : (
          <AdminUnreachable what="The landlord verification queue" />
        )}
      </div>
    </AdminFrame>
  );
}
