import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CustomerDealPanel, type CustomerDealDetail } from '@/components/deals/customer-deal-panel';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getCurrentUser, getSessionToken } from '@/lib/auth/session';
import { convexQuery } from '@/lib/data/convex-client';

export const metadata: Metadata = {
  title: 'Deal & final payment — WEB INFO-NET',
  description: 'Agree terms, make final payment, and view receipts and commission settlement.',
};

export default async function CustomerDealDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AppShell title="Deal & final payment" subtitle="Complete your property transaction">
        <Card>
          <CardContent className="flex flex-col gap-3 py-6">
            <p className="text-[14px] text-ink-600">Sign in to complete your final payment.</p>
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
  const detail = await convexQuery<CustomerDealDetail | null>(
    'transactions:getMyDeal',
    { transactionId: id },
    token,
  ).catch(() => null);

  if (!detail) {
    notFound();
  }

  return (
    <AppShell
      title={detail.property?.title ?? detail.deal.title}
      subtitle={`${detail.deal.kind === 'rental' ? 'Rental' : 'Purchase'} · ${detail.agency?.name ?? 'Verified agency'}`}
    >
      <CustomerDealPanel detail={detail} />
    </AppShell>
  );
}
