import { Building2, Landmark } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { formatCurrency } from '@webinfo-net/shared';

import { SignOutButton } from '@/components/layout/sign-out-button';
import { RoleWelcome } from '@/components/onboarding/role-welcome';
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

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
          Your account
        </p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Your properties
        </h1>
        <p className="mt-2 max-w-2xl text-body text-ink-500">
          The properties you hold, and the agency looking after them for you.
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
          <Card key={record.landlord.id}>
            <CardContent className="py-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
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
                <Badge variant={record.landlord.isVerified ? 'soft' : 'neutral'} size="sm">
                  {record.landlord.isVerified ? 'Verified' : 'Not verified'}
                </Badge>
              </div>

              {record.properties.length === 0 ? (
                <p className="mt-5 border-t border-ink-100 pt-4 text-[13px] text-ink-500">
                  This record holds no property at the moment.
                </p>
              ) : (
                <ul className="mt-5 divide-y divide-ink-100 border-t border-ink-100">
                  {record.properties.map((entry) => (
                    <li
                      key={entry.ownershipId}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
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
                      <div className="flex items-center gap-3">
                        <span className="text-[12px] text-ink-500">
                          {entry.sharePercent}% · {entry.ownershipType}
                        </span>
                        <span className="text-[13px] font-semibold tabular-nums text-ink-900">
                          {entry.property.rentAmount
                            ? formatCurrency(entry.property.rentAmount)
                            : entry.property.price
                              ? formatCurrency(entry.property.price)
                              : '—'}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}

        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="outline" asChild>
            <Link href="/account">
              <Building2 className="size-4" aria-hidden />
              Back to your account
            </Link>
          </Button>
          <SignOutButton />
        </div>
      </div>
    </div>
  );
}
