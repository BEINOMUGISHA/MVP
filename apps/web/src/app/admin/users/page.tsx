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
  listPlatformUsers,
  type PlatformUserSummary,
} from '@/lib/data/platform-admin-repository';

import { setUserRoleAction, setUserSuspendedAction } from '../actions';

export const metadata: Metadata = {
  title: 'Users — Platform administration',
  description: 'Every account on the platform, what it may do, and whether it is active.',
};

/** The roles an account may hold. */
const ROLES = [
  { value: 'platform-super-admin', label: 'Platform super administrator' },
  { value: 'platform-support-admin', label: 'Platform support administrator' },
  { value: 'platform-admin', label: 'Platform administrator' },
  { value: 'agency-owner', label: 'Agency owner' },
  { value: 'agency-admin', label: 'Agency administrator' },
  { value: 'agency-manager', label: 'Agency manager' },
  { value: 'property-manager', label: 'Property manager' },
  { value: 'agent', label: 'Agent' },
  { value: 'landlord', label: 'Landlord' },
  { value: 'tenant', label: 'Tenant' },
  { value: 'buyer', label: 'Buyer' },
  { value: 'property-seeker', label: 'Property seeker' },
  { value: 'customer', label: 'Customer' },
] as const;

/**
 * User management.
 *
 * Two decisions live here: whether an account may sign in, and what it is
 * allowed to do. The second is the more consequential of the two, and every
 * change to it is written to the audit trail with the reason attached.
 */
export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{
    role?: string;
    state?: string;
    kycStatus?: string;
    search?: string;
    page?: string;
    notice?: string;
    message?: string;
  }>;
}) {
  const context = await getPlatformContext();
  const { role, state, kycStatus, search, page, notice, message } = await searchParams;

  const [users, counts] = await Promise.all([
    listPlatformUsers({
      role: role ?? 'all',
      state: state ?? 'all',
      kycStatus: kycStatus ?? 'all',
      search: search || undefined,
      page: page ? Number(page) : undefined,
    }),
    getUserCounts(),
  ]);

  const columns: AdminColumn<PlatformUserSummary>[] = [
    {
      key: 'person',
      header: 'Person',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.fullName}</p>
          <p className="text-[12px] text-ink-500">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (row) => row.phone,
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => (
        <StatusPill
          label={ROLES.find((entry) => entry.value === row.role)?.label ?? row.role}
          tone={row.role.startsWith('platform-') ? 'info' : 'neutral'}
        />
      ),
    },
    {
      key: 'agency',
      header: 'Agency',
      render: (row) =>
        row.memberships.length === 0 ? (
          <span className="text-ink-400">None</span>
        ) : (
          <div>
            <p>{row.defaultAgencyName ?? row.memberships.map((m) => m.agencyName).join(', ')}</p>
            {row.membershipCount > 1 ? (
              <p className="text-[12px] text-ink-500">{row.membershipCount} memberships</p>
            ) : null}
          </div>
        ),
    },
    {
      key: 'identity',
      header: 'Identity',
      render: (row) => <StatusPill label={row.kycStatus} tone={toneForStatus(row.kycStatus)} />,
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
      key: 'suspend',
      header: 'Access',
      render: (row) => (
        <form action={setUserSuspendedAction} className="flex items-center gap-2">
          <input type="hidden" name="userId" value={row.id} />
          <input type="hidden" name="isSuspended" value={row.isSuspended ? 'false' : 'true'} />
          <input type="hidden" name="back" value="/admin/users" />
          <input
            type="text"
            name="reason"
            aria-label="Reason for changing this person's access"
            placeholder="Reason (optional)"
            className="h-8 w-32 rounded-lg border border-ink-200 px-2 text-[12px] outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            className="whitespace-nowrap rounded-lg border border-ink-200 px-2.5 py-1.5 text-[12px] font-semibold text-ink-700 transition-colors hover:border-emerald-600 hover:text-emerald-900"
          >
            {row.isSuspended ? 'Restore' : 'Suspend'}
          </button>
        </form>
      ),
    },
    {
      key: 'role-change',
      header: 'Change role',
      render: (row) => (
        <form action={setUserRoleAction} className="flex items-center gap-2">
          <input type="hidden" name="userId" value={row.id} />
          <input type="hidden" name="back" value="/admin/users" />
          <select
            name="role"
            aria-label="Role"
            defaultValue={row.role}
            className="h-8 rounded-lg border border-ink-200 bg-white px-2 text-[12px] outline-none focus:border-emerald-600"
          >
            {ROLES.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            name="reason"
            aria-label="Reason for the role change"
            placeholder="Reason"
            className="h-8 w-28 rounded-lg border border-ink-200 px-2 text-[12px] outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            className="whitespace-nowrap rounded-lg border border-ink-200 px-2.5 py-1.5 text-[12px] font-semibold text-ink-700 transition-colors hover:border-emerald-600 hover:text-emerald-900"
          >
            Apply
          </button>
        </form>
      ),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Users"
      subtitle="Every account on the platform. A role change is recorded in the audit trail with the reason attached."
    >
      <div className="flex flex-col gap-6">
        <AdminNotice notice={notice} message={message} />

        {counts ? (
          <MetricGrid>
            <MetricTile label="Accounts" value={counts.total.toLocaleString('en-UG')} />
            <MetricTile
              label="Suspended"
              value={counts.suspended.toLocaleString('en-UG')}
              tone={counts.suspended > 0 ? 'danger' : 'neutral'}
            />
            <MetricTile
              label="Locked out"
              value={counts.locked.toLocaleString('en-UG')}
              hint="Too many failed sign-ins"
              tone={counts.locked > 0 ? 'warning' : 'neutral'}
            />
            <MetricTile
              label="Checks waiting"
              value={counts.pending.toLocaleString('en-UG')}
              tone={counts.pending > 0 ? 'warning' : 'neutral'}
            />
            <MetricTile
              label="Platform staff"
              value={counts.platformStaff.toLocaleString('en-UG')}
            />
          </MetricGrid>
        ) : null}

        <AdminFilterBar
          search={search}
          searchPlaceholder="Search a name, email or phone number…"
          filters={[
            {
              name: 'role',
              label: 'Role',
              options: [
                { value: 'all', label: 'All' },
                ...ROLES.map((r) => ({ value: r.value, label: r.label })),
              ],
            },
            {
              name: 'state',
              label: 'State',
              options: [
                { value: 'all', label: 'All' },
                { value: 'active', label: 'Active' },
                { value: 'suspended', label: 'Suspended' },
              ],
            },
            {
              name: 'kycStatus',
              label: 'Identity',
              options: [
                { value: 'all', label: 'All' },
                { value: 'verified', label: 'Verified' },
                { value: 'pending', label: 'Waiting' },
                { value: 'unverified', label: 'Unverified' },
                { value: 'rejected', label: 'Rejected' },
              ],
            },
          ]}
        />

        {users ? (
          <>
            <AdminTable
              columns={columns}
              rows={users.rows}
              rowKey={(row) => row.id}
              emptyMessage="No account matches that filter."
              emptyHint="Try another role, or clear the search."
            />
            <AdminPager
              page={users.page}
              pageCount={users.pageCount}
              total={users.total}
              pageSize={users.pageSize}
              basePath="/admin/users"
              query={{ role, state, kycStatus, search }}
            />
          </>
        ) : (
          <AdminUnreachable what="The user list" />
        )}
      </div>
    </AdminFrame>
  );
}
