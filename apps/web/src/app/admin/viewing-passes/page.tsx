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
  getModerationCounts,
  listPlatformViewingPackages,
  listPlatformViewingPasses,
  type PlatformViewingPackageSummary,
  type PlatformViewingPassSummary,
} from '@/lib/data/platform-admin-repository';

import { setPackageActiveAction } from '../actions';

export const metadata: Metadata = {
  title: 'Viewing passes — Platform administration',
  description: 'The bundles of viewings agencies sell, and the passes that have been sold.',
};

/**
 * Viewing-pass management.
 *
 * A viewing pass is the permission to walk into a property. The packages are
 * the offer; the passes are what people have bought. Both are on this screen
 * because a package that is wrong is a package that has already been sold
 * wrong.
 */
export default async function AdminViewingPassesPage({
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

  const [packages, passes, counts] = await Promise.all([
    listPlatformViewingPackages({ search: search || undefined }),
    listPlatformViewingPasses({
      status: status ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
    getModerationCounts(),
  ]);

  const packageColumns: AdminColumn<PlatformViewingPackageSummary>[] = [
    {
      key: 'package',
      header: 'Package',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.name}</p>
          <p className="text-[12px] text-ink-500">{row.packageType}</p>
        </div>
      ),
    },
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => row.agencyName,
    },
    {
      key: 'scope',
      header: 'Scope',
      render: (row) => <span className="text-[12px] text-ink-600">{row.scope}</span>,
    },
    {
      key: 'price',
      header: 'Price',
      numeric: true,
      render: (row) => formatCurrency(row.price),
    },
    {
      key: 'credits',
      header: 'Credits',
      numeric: true,
      render: (row) => row.credits.toLocaleString('en-UG'),
    },
    {
      key: 'validity',
      header: 'Valid for',
      render: (row) => `${row.validityDays} days`,
    },
    {
      key: 'state',
      header: 'State',
      render: (row) => (
        <StatusPill
          label={row.isActive ? 'on sale' : 'off sale'}
          tone={row.isActive ? 'positive' : 'neutral'}
        />
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => (
        <form action={setPackageActiveAction} className="flex items-center gap-2">
          <input type="hidden" name="packageId" value={row.id} />
          <input type="hidden" name="isActive" value={row.isActive ? 'false' : 'true'} />
          <input type="hidden" name="back" value="/admin/viewing-passes" />
          <input
            type="text"
            name="reason"
            placeholder="Reason (optional)"
            aria-label="Reason for changing the package's status"
            className="h-8 w-32 rounded-lg border border-ink-200 px-2 text-[12px] outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            className="whitespace-nowrap rounded-lg border border-ink-200 px-2.5 py-1.5 text-[12px] font-semibold text-ink-700 transition-colors hover:border-emerald-600 hover:text-emerald-900"
          >
            {row.isActive ? 'Take off sale' : 'Put on sale'}
          </button>
        </form>
      ),
    },
  ];

  const passColumns: AdminColumn<PlatformViewingPassSummary>[] = [
    {
      key: 'code',
      header: 'Code',
      render: (row) => <span className="font-semibold text-ink-900">{row.code}</span>,
    },
    {
      key: 'property',
      header: 'Property',
      render: (row) => (
        <div>
          <p>{row.propertyTitle}</p>
          <p className="text-[12px] text-ink-500">{row.agencyName}</p>
        </div>
      ),
    },
    {
      key: 'guest',
      header: 'Guest',
      render: (row) => (
        <div>
          <p>{row.guestName}</p>
          <p className="text-[12px] text-ink-500">{row.guestPhone}</p>
        </div>
      ),
    },
    {
      key: 'preferred',
      header: 'Preferred',
      render: (row) => (
        <div>
          <p>{row.preferredDate}</p>
          <p className="text-[12px] text-ink-500">{row.preferredSlot}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusPill label={row.status} tone={toneForStatus(row.status)} />,
    },
    {
      key: 'expires',
      header: 'Expires',
      render: (row) =>
        row.isExpired ? (
          <StatusPill label="expired" tone="danger" />
        ) : (
          <DateCell value={row.validUntil} />
        ),
    },
    {
      key: 'bought',
      header: 'Bought',
      render: (row) => <DateCell value={row.createdAt} />,
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Viewing passes"
      subtitle="The bundles of viewings agencies sell, and the passes that have been bought."
    >
      <div className="flex flex-col gap-8">
        <AdminNotice notice={notice} message={message} />

        {counts ? (
          <MetricGrid>
            <MetricTile
              label="Requested"
              value={(counts.passes.requested ?? 0).toLocaleString('en-UG')}
              tone={(counts.passes.requested ?? 0) > 0 ? 'warning' : 'neutral'}
            />
            <MetricTile
              label="Confirmed"
              value={(counts.passes.confirmed ?? 0).toLocaleString('en-UG')}
              tone="positive"
            />
            <MetricTile label="Used" value={(counts.passes.used ?? 0).toLocaleString('en-UG')} />
            <MetricTile
              label="Expired"
              value={(counts.passes.expired ?? 0).toLocaleString('en-UG')}
              tone={(counts.passes.expired ?? 0) > 0 ? 'danger' : 'neutral'}
            />
            <MetricTile
              label="Declined"
              value={(counts.passes.declined ?? 0).toLocaleString('en-UG')}
            />
          </MetricGrid>
        ) : null}

        <section>
          <SectionHeading
            title="Packages on sale"
            description="Taking a package off sale stops new purchases. The passes that were already sold stay valid."
          />
          {packages ? (
            <AdminTable
              columns={packageColumns}
              rows={packages.rows}
              rowKey={(row) => row.id}
              emptyMessage="No package matches that search."
              emptyHint="Agencies create packages from their own dashboard."
            />
          ) : (
            <AdminUnreachable what="The package list" />
          )}
        </section>

        <section>
          <SectionHeading
            title="Passes sold"
            description="Every viewing pass that has been bought."
          />
          <AdminFilterBar
            search={search}
            searchPlaceholder="Search a code, guest or property…"
            filters={[
              {
                name: 'status',
                label: 'Status',
                options: [
                  { value: 'all', label: 'All' },
                  { value: 'requested', label: 'Requested' },
                  { value: 'confirmed', label: 'Confirmed' },
                  { value: 'used', label: 'Used' },
                  { value: 'expired', label: 'Expired' },
                  { value: 'declined', label: 'Declined' },
                ],
              },
            ]}
          />
          {passes ? (
            <>
              <div className="mt-4">
                <AdminTable
                  columns={passColumns}
                  rows={passes.rows}
                  rowKey={(row) => row.id}
                  emptyMessage="No pass matches that filter."
                />
              </div>
              <AdminPager
                page={passes.page}
                pageCount={passes.pageCount}
                total={passes.total}
                pageSize={passes.pageSize}
                basePath="/admin/viewing-passes"
                query={{ status, search }}
              />
            </>
          ) : (
            <AdminUnreachable what="The pass list" />
          )}
        </section>
      </div>
    </AdminFrame>
  );
}
