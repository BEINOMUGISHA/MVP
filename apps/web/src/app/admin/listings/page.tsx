import { formatCompactCurrency, formatPrice } from '@webinfo-net/shared';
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
  getModerationCounts,
  listPlatformListings,
  type PlatformListingSummary,
} from '@/lib/data/platform-admin-repository';

import { decideListingAction } from '../actions';

export const metadata: Metadata = {
  title: 'Listings — Platform administration',
  description: 'The properties waiting for a moderator, and the ones already decided.',
};

/**
 * Property moderation.
 *
 * The platform's eye on the public site. A listing that goes live has been
 * looked at by somebody, and that somebody is the platform rather than the
 * agency that wrote it.
 */
export default async function AdminListingsPage({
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

  const [listings, counts] = await Promise.all([
    listPlatformListings({
      status: status ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
    getModerationCounts(),
  ]);

  const columns: AdminColumn<PlatformListingSummary>[] = [
    {
      key: 'listing',
      header: 'Listing',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.title}</p>
          <p className="text-[12px] text-ink-500">
            {row.propertyType} · {row.transactionType}
          </p>
        </div>
      ),
    },
    {
      key: 'agency',
      header: 'Agency',
      render: (row) => (
        <div>
          <p>{row.agencyName}</p>
          {row.agentName ? <p className="text-[12px] text-ink-500">{row.agentName}</p> : null}
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      numeric: true,
      render: (row) => {
        const amount = row.price ?? row.rentAmount;
        if (amount === undefined) return <span className="text-ink-400">—</span>;
        return (
          <span>
            {row.rentAmount && !row.price
              ? formatPrice(row.rentAmount, { compact: true })
              : formatCompactCurrency(amount)}
            {row.rentAmount && !row.price ? (
              <span className="block text-[12px] font-normal text-ink-500">per month</span>
            ) : null}
          </span>
        );
      },
    },
    {
      key: 'location',
      header: 'Location',
      render: (row) => (
        <div>
          <p>{row.district ?? '—'}</p>
          {row.city ? <p className="text-[12px] text-ink-500">{row.city}</p> : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div>
          <StatusPill label={row.status} tone={toneForStatus(row.status)} />
          {row.moderationNotes ? (
            <p className="mt-1 max-w-[220px] text-[12px] text-ink-500">{row.moderationNotes}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'wait',
      header: 'Wait',
      render: (row) =>
        row.status === 'pending-review' ? (
          <span className={row.waitingDays > 3 ? 'font-semibold text-danger' : undefined}>
            {row.waitingDays === 0 ? 'Today' : `${row.waitingDays} days`}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'moderated',
      header: 'Moderated',
      render: (row) =>
        row.moderatedAt ? (
          <DateCell value={row.moderatedAt} />
        ) : (
          <span className="text-ink-400">Not yet</span>
        ),
    },
    {
      key: 'decision',
      header: 'Decision',
      render: (row) =>
        row.status !== 'pending-review' ? (
          <span className="text-[12px] text-ink-500">Decided</span>
        ) : (
          <form action={decideListingAction} className="flex flex-col gap-2">
            <input type="hidden" name="propertyId" value={row.id} />
            <input type="hidden" name="back" value="/admin/listings" />
            <textarea
              name="reason"
              aria-label="What you checked, or what to change"
              rows={2}
              required
              placeholder="What you checked, or what to change."
              className="w-64 rounded-lg border border-ink-200 px-2 py-1.5 text-[12px] outline-none focus:border-emerald-600"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                name="decision"
                value="published"
                className="rounded-lg bg-emerald-900 px-2.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800"
              >
                Publish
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
      title="Listings"
      subtitle="The properties on the platform. A listing that goes live has been looked at by the platform."
    >
      <div className="flex flex-col gap-6">
        <AdminNotice notice={notice} message={message} />

        {counts ? (
          <MetricGrid>
            <MetricTile label="Listings" value={counts.totalListings.toLocaleString('en-UG')} />
            <MetricTile
              label="Published"
              value={(counts.listings.published ?? 0).toLocaleString('en-UG')}
              tone="positive"
            />
            <MetricTile
              label="Waiting"
              value={(counts.listings['pending-review'] ?? 0).toLocaleString('en-UG')}
              hint="Waiting for a moderator"
              tone={(counts.listings['pending-review'] ?? 0) > 0 ? 'warning' : 'neutral'}
            />
            <MetricTile
              label="Turned down"
              value={(counts.listings.rejected ?? 0).toLocaleString('en-UG')}
              tone={(counts.listings.rejected ?? 0) > 0 ? 'danger' : 'neutral'}
            />
            <MetricTile
              label="Drafts"
              value={(counts.listings.draft ?? 0).toLocaleString('en-UG')}
            />
          </MetricGrid>
        ) : null}

        <AdminFilterBar
          search={search}
          searchPlaceholder="Search a listing, agency or agent…"
          filters={[
            {
              name: 'status',
              label: 'Status',
              options: [
                { value: 'all', label: 'All' },
                { value: 'pending-review', label: 'Waiting for review' },
                { value: 'published', label: 'Published' },
                { value: 'draft', label: 'Draft' },
                { value: 'rejected', label: 'Turned down' },
                { value: 'expired', label: 'Expired' },
                { value: 'rented', label: 'Rented' },
                { value: 'sold', label: 'Sold' },
              ],
            },
          ]}
        />

        {listings ? (
          <>
            <AdminTable
              columns={columns}
              rows={listings.rows}
              rowKey={(row) => row.id}
              emptyMessage="No listing matches that filter."
              emptyHint="Try another status, or clear the search."
            />
            <AdminPager
              page={listings.page}
              pageCount={listings.pageCount}
              total={listings.total}
              pageSize={listings.pageSize}
              basePath="/admin/listings"
              query={{ status, search }}
            />
          </>
        ) : (
          <AdminUnreachable what="The listings list" />
        )}
      </div>
    </AdminFrame>
  );
}
