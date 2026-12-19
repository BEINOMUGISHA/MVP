import { Bell, Home, RefreshCw } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { formatCurrency, formatDate } from '@webinfo-net/shared';

import { SignOutButton } from '@/components/layout/sign-out-button';
import { RoleWelcome } from '@/components/onboarding/role-welcome';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { getCurrentUser } from '@/lib/auth/session';
import { getMyNotifications, getMyRenewals, getMyTenancy } from '@/lib/data/account-repository';

export const metadata: Metadata = {
  title: 'Your tenancy',
  description: 'Your lease, your rent, your renewals and what the agency has told you.',
  alternates: { canonical: '/account/tenancy' },
};

/**
 * The tenant's own dashboard.
 *
 * A tenant sees the lease they are on, the rent the schedule asks for, the
 * renewals offered on it and the messages the agency has sent them. Nothing
 * here belongs to another tenant, and the backend checks that before it
 * answers.
 */
export default async function TenancyPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="container-page py-16">
        <EmptyState
          layout="page"
          icon={Home}
          title="Sign in to see your tenancy"
          description="Your lease, your rent and your renewals are yours alone. Sign in to reach them."
          action={{ label: 'Sign in', href: '/login' }}
        />
      </div>
    );
  }

  const [tenancies, renewals, notifications] = await Promise.allSettled([
    getMyTenancy(),
    getMyRenewals(),
    getMyNotifications(),
  ]);

  const records = tenancies.status === 'fulfilled' ? tenancies.value : [];
  const offeredRenewals = renewals.status === 'fulfilled' ? renewals.value : [];
  const inbox = notifications.status === 'fulfilled' ? notifications.value : [];

  if (records.length === 0) {
    return (
      <div className="container-page py-10 lg:py-14">
        <header className="mb-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
            Your account
          </p>
          <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
            Your tenancy
          </h1>
          <Link
            href="/getting-started"
            className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline"
          >
            Open the quick guide
          </Link>
        </header>

        <div className="mb-6">
          <RoleWelcome role="tenant" name={user.fullName} />
        </div>

        <Card>
          <CardContent className="py-8">
            <EmptyState
              icon={Home}
              title="No tenancy is on your account"
              description="When the agency links your account to your tenancy, your lease, your rent and your renewals appear here. Ask them to link it if you have been renting already."
              action={{ label: 'Browse properties', href: '/listings?transactionType=rent' }}
              secondaryAction={{ label: 'Contact support', href: '/support' }}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
          Your account
        </p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Your tenancy
        </h1>
        <p className="mt-2 max-w-2xl text-body text-ink-500">
          Your lease and your rent, as the agency has them. Only you and the agency that holds the
          lease can see them.
        </p>
        <Link
          href="/getting-started"
          className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline"
        >
          Open the quick guide
        </Link>
      </header>

      <div className="flex flex-col gap-6">
        {records.map((record) => (
          <Card key={record.tenant._id}>
            <CardContent className="py-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-h5 font-bold text-ink-900">
                    {record.property?.title ?? 'Your home'}
                  </h2>
                  <p className="mt-1 text-[13px] text-ink-500">
                    {[record.property?.area, record.property?.district, record.property?.city]
                      .filter(Boolean)
                      .join(', ') || 'The address is held until the viewing is confirmed.'}
                  </p>
                </div>
                <Badge variant={record.lease?.status === 'active' ? 'soft' : 'neutral'} size="sm">
                  {record.lease?.status ?? 'no lease'}
                </Badge>
              </div>

              {record.lease ? (
                <dl className="mt-5 grid gap-4 border-t border-ink-100 pt-4 sm:grid-cols-3">
                  <Figure label="Rent" value={formatCurrency(record.lease.rentAmount)} />
                  <Figure
                    label="Lease runs"
                    value={
                      formatDate(record.lease.startDate) + ' — ' + formatDate(record.lease.endDate)
                    }
                  />
                  <Figure
                    label="Rent due"
                    value={
                      record.schedule?.dueDayOfMonth
                        ? 'Day ' + record.schedule.dueDayOfMonth + ' each month'
                        : 'On the lease terms'
                    }
                  />
                </dl>
              ) : null}
            </CardContent>
          </Card>
        ))}

        {offeredRenewals.length > 0 ? (
          <Card>
            <CardContent className="py-5">
              <h2 className="font-display text-h5 font-bold text-ink-900">Renewals</h2>
              <p className="mt-1 text-[13px] text-ink-500">
                Offers the agency has made on your lease.
              </p>
              <ul className="mt-4 divide-y divide-ink-100">
                {offeredRenewals.map((renewal) => (
                  <li
                    key={renewal._id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-[13px] font-semibold text-ink-900">
                        {formatCurrency(renewal.proposedRent)}
                        {renewal.proposedEndDate
                          ? ' until ' + formatDate(renewal.proposedEndDate)
                          : ''}
                      </p>
                      <p className="text-[12px] text-ink-500">
                        Offered on {formatDate(renewal.createdAt)}
                      </p>
                    </div>
                    <Badge variant="outline" size="sm">
                      {renewal.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-h5 font-bold text-ink-900">Messages</h2>
                <p className="mt-1 text-[13px] text-ink-500">
                  What the agency has told you about your rent, your lease and your maintenance.
                </p>
              </div>
              <Bell className="size-5 text-ink-400" aria-hidden />
            </div>

            {inbox.length === 0 ? (
              <p className="mt-4 border-t border-ink-100 pt-4 text-[13px] text-ink-500">
                Nothing waiting for you.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-ink-100 border-t border-ink-100">
                {inbox.slice(0, 10).map((notification) => (
                  <li key={notification._id} className="py-3">
                    <p className="text-[13px] font-semibold text-ink-900">{notification.title}</p>
                    {notification.body ? (
                      <p className="mt-0.5 text-[13px] text-ink-600">{notification.body}</p>
                    ) : null}
                    <p className="mt-1 text-[12px] text-ink-400">
                      {formatDate(notification.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-3">
          <Button size="sm" variant="outline" asChild>
            <Link href="/viewings">Your viewings</Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link href="/wallet">Your wallet</Link>
          </Button>
          <Button size="sm" variant="ghost" asChild>
            <Link href="/account">
              <RefreshCw className="size-4" aria-hidden />
              Back to your account
            </Link>
          </Button>
          <SignOutButton />
        </div>
      </div>
    </div>
  );
}

/** One label and one value, side by side. */
function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-500">{label}</dt>
      <dd className="mt-0.5 text-[13px] font-semibold text-ink-900">{value}</dd>
    </div>
  );
}
