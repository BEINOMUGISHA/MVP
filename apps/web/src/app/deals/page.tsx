import type { Metadata } from 'next';
import Link from 'next/link';

import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getCurrentUser, getSessionToken } from '@/lib/auth/session';
import { convexQuery } from '@/lib/data/convex-client';

export const metadata: Metadata = {
  title: 'My deals — WEB INFO-NET',
  description: 'Review your agreed properties, pay final amounts, and download payment receipts.',
};

interface CustomerDealSummary {
  id: string;
  title: string;
  kind: 'rental' | 'purchase';
  stage: string;
  dealValue: number;
  paidTotal: number;
  currency: string;
  propertyTitle: string;
  agencyName: string;
  updatedAt: number;
}

export default async function MyDealsPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AppShell title="My deals" subtitle="Your property offers and final payments">
        <Card>
          <CardContent className="flex flex-col gap-3 py-6">
            <p className="text-[14px] text-ink-600">
              Sign in to view your deals, complete final payment, and access official receipts.
            </p>
            <div>
              <Button asChild>
                <Link href="/login">Sign in</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const token = await getSessionToken();
  const deals =
    (await convexQuery<CustomerDealSummary[]>('transactions:listMyDeals', {}, token)) ?? [];

  return (
    <AppShell
      title="My deals"
      subtitle="Agree terms, complete final payment, and view official receipts"
    >
      {deals.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col gap-3 py-6">
            <p className="text-[14px] text-ink-600">
              No active deals yet. Book a viewing, visit a property, and choose &ldquo;Ready to
              Pay&rdquo; to start a deal with the agency and landlord.
            </p>
            <div>
              <Button asChild>
                <Link href="/listings">Browse properties</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {deals.map((deal) => (
            <Card key={deal.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 py-5">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-ink-900">
                      {deal.propertyTitle}
                    </h2>
                    <Badge variant={deal.stage === 'completed' ? 'action' : 'gold'}>
                      {deal.stage.replace(/-/g, ' ')}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[13px] text-ink-600">
                    {deal.agencyName} · {deal.kind === 'rental' ? 'Rental' : 'Purchase'} · Agreed{' '}
                    {deal.dealValue.toLocaleString('en-UG')} {deal.currency}
                  </p>
                </div>
                <Button asChild>
                  <Link href={`/deals/${deal.id}`}>Open deal &amp; pay</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
