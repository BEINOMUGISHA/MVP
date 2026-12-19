import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Building2 } from 'lucide-react';

import { formatCurrency } from '@webinfo-net/shared';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { getCurrentUser, getSessionToken } from '@/lib/auth/session';
import { convexQuery } from '@/lib/data/convex-client';

export const metadata: Metadata = { title: 'Landlord portfolio — WEB INFO-NET' };

interface LandlordPortfolio {
  landlord: { _id: string; fullName: string; companyName?: string; isVerified: boolean };
  properties: Array<{
    propertyId: string;
    title: string;
    address: string;
    district?: string | null;
    isOccupied: boolean;
    rentAmount: number;
    income: number;
  }>;
  totalProperties: number;
  occupiedProperties: number;
  occupancyRate: number;
  totalIncome: number;
}

/** User-scoped dashboard: the backend returns only portfolios linked to this account. */
export default async function LandlordDashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?redirectTo=%2Flandlord');
  if (user.role !== 'landlord') redirect('/listings');

  const token = await getSessionToken();
  let portfolios: LandlordPortfolio[] | null = null;
  try {
    portfolios = await convexQuery<LandlordPortfolio[]>('portfolio:myPortfolio', {}, token);
  } catch {
    return (
      <AppShell
        title="Landlord portfolio"
        permissions={[]}
        userName={user.fullName}
        userAvatarUrl={user.avatarUrl}
      >
        <Card>
          <CardContent className="py-6">
            <ErrorState
              title="Portfolio unavailable"
              description="We could not load your linked properties. Try again shortly."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const properties = portfolios.flatMap((portfolio) => portfolio.properties);
  const occupied = portfolios.reduce((sum, portfolio) => sum + portfolio.occupiedProperties, 0);
  const income = portfolios.reduce((sum, portfolio) => sum + portfolio.totalIncome, 0);

  return (
    <AppShell
      title="Your property portfolio"
      subtitle="Properties linked to your landlord account"
      permissions={[]}
      userName={user.fullName}
      userAvatarUrl={user.avatarUrl}
    >
      <div className="flex flex-col gap-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <Metric title="Properties" value={properties.length.toLocaleString('en-UG')} />
          <Metric title="Occupied" value={`${occupied} / ${properties.length}`} />
          <Metric
            title="Occupancy rate"
            value={`${properties.length ? Math.round((occupied / properties.length) * 100) : 0}%`}
          />
          <Metric title="Reported income" value={formatCurrency(income)} />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Your properties</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {properties.length ? (
              <ul className="divide-y divide-ink-100">
                {properties.map((property) => (
                  <li
                    key={property.propertyId}
                    className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold text-ink-900">{property.title}</p>
                      <p className="text-sm text-ink-500">
                        {property.address}
                        {property.district ? ` · ${property.district}` : ''}
                      </p>
                    </div>
                    <p className="text-sm text-ink-600">
                      {property.isOccupied ? 'Occupied' : 'Vacant'} · Rent{' '}
                      {formatCurrency(property.rentAmount)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Building2}
                title="No properties linked yet"
                description="Ask your managing agency to verify your ownership and link the property to the email on this account. Once it is linked, your occupancy and rent updates will appear here."
                action={{ label: 'Contact support', href: '/support' }}
                secondaryAction={{ label: 'Browse agencies', href: '/agencies' }}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function Metric({ title, value }: { title: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-ink-500">{title}</p>
        <p className="mt-2 break-words font-display text-xl font-bold text-ink-900">{value}</p>
      </CardContent>
    </Card>
  );
}
