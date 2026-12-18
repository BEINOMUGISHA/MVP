import { Building2, Home, Landmark, Wallet } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { formatLocaleCurrency } from '@webinfo-net/shared';

import { SignOutButton } from '@/components/layout/sign-out-button';
import { RoleWelcome } from '@/components/onboarding/role-welcome';
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { getCurrentUser } from '@/lib/auth/session';
import { getMyLandlordRecords } from '@/lib/data/account-repository';

export const metadata: Metadata = {
  title: 'Your properties',
  description: 'The properties you own, and the agency looking after them.',
  alternates: { canonical: '/account/landlord' },
};

/**
 * The landlord's own dashboard.
 *
 * A landlord is normally an agency's counterparty rather than a user of the
 * platform, and most have no account at all. When one does, the account is
 * linked to the landlord record and this page shows the properties that
 * record holds.
 *
 * The numbers are the landlord's own: the share they own, the rent the
 * property carries, and the agency that manages it. The agency's own records
 * stay with the agency.
 */
export default async function LandlordPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="container-page py-16">
        <EmptyState
          layout="page"
          icon={Landmark}
          title="Sign in to see your properties"
          description="The properties you own and the agency looking after them are yours alone. Sign in to reach them."
          action={{ label: 'Sign in', href: '/login' }}
        />
      </div>
    );
  }

  const settled = await Promise.allSettled([getMyLandlordRecords()]);
  const records = settled[0].status === 'fulfilled' ? settled[0].value : [];

  if (records.length === 0) {
    return (
      <div className="container-page py-10 lg:py-14">
        <header className="mb-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
            Your account
          </p>
          <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
            Your properties
          </h1>
          <Link
            href="/getting-started"
            className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline"
          >
            Open the quick guide
          </Link>
        </header>

        <div className="mb-6">
          <RoleWelcome role="landlord" name={user.fullName} />
        </div>

        <Card>
          <CardContent className="py-8">
            <EmptyState
              icon={Landmark}
              title="No property is linked to your account"
              description="Landlords are recorded by the agency that manages the property. Ask your agency to link your account and your properties will appear here."
              action={{ label: 'Ask for support', href: '/support' }}
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  const propertyRows = records.flatMap((record) => record.properties);
  const propertyCount = new Set(propertyRows.map((entry) => entry.property.id)).size;
  const managedAgencyCount = new Set(
    records.flatMap((record) => (record.agency ? [record.agency.id] : [])),
  ).size;
  const monthlyRentShareByCurrency = new Map<string, number>();
  for (const entry of propertyRows) {
    if (!entry.property.rentAmount) continue;
    const currency = entry.property.currency ?? 'UGX';
    const share = (entry.property.rentAmount * Math.min(100, entry.sharePercent)) / 100;
    monthlyRentShareByCurrency.set(
      currency,
      (monthlyRentShareByCurrency.get(currency) ?? 0) + share,
    );
  }
  const monthlyRentShareValues = [...monthlyRentShareByCurrency.entries()];
  const monthlyRentShare =
    monthlyRentShareValues.length > 1
      ? 'Multiple currencies'
      : formatLocaleCurrency(
          monthlyRentShareValues[0]?.[1] ?? 0,
          monthlyRentShareValues[0]?.[0] ?? 'UGX',
          'en',
        );

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="relative mb-7 overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-800 px-6 py-7 text-white shadow-lg sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute -right-14 -top-20 size-64 rounded-full border border-white/10 bg-white/[0.03]" />
        <div className="pointer-events-none absolute -bottom-32 right-28 size-72 rounded-full border border-white/10" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-100/75">
              Landlord portfolio
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
              Your properties
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-emerald-50/75">
              Your ownership, rental income share and the agencies looking after each property.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              asChild
              className="border-white/25 bg-white/10 text-white hover:bg-white/15"
            >
              <Link href="/getting-started">Open quick guide</Link>
            </Button>
            <SignOutButton />
          </div>
        </div>
      </header>

      <section
        aria-label="Portfolio summary"
        className="mb-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <StatCard
          label="Properties in your portfolio"
          value={propertyCount}
          icon={Home}
          tone="emerald"
          footnote="Distinct properties linked to your account"
        />
        <StatCard
          label="Estimated monthly rent share"
          value={monthlyRentShare}
          icon={Wallet}
          tone="green"
          footnote={
            monthlyRentShareValues.length > 1
              ? monthlyRentShareValues
                  .map(([currency, amount]) => formatLocaleCurrency(amount, currency, 'en'))
                  .join(' · ')
              : 'Based on recorded rents and your ownership shares'
          }
        />
        <StatCard
          label="Managing agencies"
          value={managedAgencyCount}
          icon={Building2}
          tone="gold"
          footnote="Agencies connected to your ownership records"
        />
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        {records.map((record) => (
          <Card key={record.landlord.id} className="overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-emerald-700 via-emerald-500 to-gold-400" />
            <CardContent className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                    <Landmark className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-h5 font-bold text-ink-900">
                      {record.landlord.companyName ?? record.landlord.fullName}
                    </h2>
                    <p className="mt-1 text-[13px] text-ink-500">
                      {record.agency ? (
                        <>
                          Managed by{' '}
                          <Link
                            href={'/agencies/' + record.agency.slug}
                            className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
                          >
                            {record.agency.name}
                          </Link>
                        </>
                      ) : (
                        'No agency is managing this record yet.'
                      )}
                    </p>
                  </div>
                </div>
                <Badge variant={record.landlord.isVerified ? 'soft' : 'neutral'} size="sm">
                  {record.landlord.isVerified ? 'Verified' : 'Not verified'}
                </Badge>
              </div>

              {record.properties.length === 0 ? (
                <p className="mt-5 border-t border-ink-100 pt-4 text-[13px] text-ink-500">
                  This record holds no property at the moment.
                </p>
              ) : (
                <ul className="mt-5 grid gap-2 border-t border-ink-100 pt-4">
                  {record.properties.map((entry) => (
                    <li
                      key={entry.ownershipId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-100 bg-surface-canvas/70 p-3.5"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 shadow-sm">
                          <Home className="size-4" aria-hidden />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-ink-900">
                            {entry.property.title}
                          </p>
                          <p className="text-[12px] text-ink-500">
                            {[entry.property.area, entry.property.district, entry.property.city]
                              .filter(Boolean)
                              .join(', ') || 'Address held by the agency'}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Badge variant="outline" size="sm">
                          {entry.sharePercent}% share · {entry.ownershipType}
                        </Badge>
                        <span className="text-[12px] font-semibold tabular-nums text-ink-700">
                          {entry.property.rentAmount
                            ? `${formatLocaleCurrency(entry.property.rentAmount, entry.property.currency ?? 'UGX', 'en')} rent`
                            : entry.property.price
                              ? `${formatLocaleCurrency(entry.property.price, entry.property.currency ?? 'UGX', 'en')} listed price`
                              : 'Value not recorded'}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}

        <div className="flex flex-wrap items-center gap-3 xl:col-span-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/account">
              <Building2 className="size-4" aria-hidden />
              Back to your account
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
