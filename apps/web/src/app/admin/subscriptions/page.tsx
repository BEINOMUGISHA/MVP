import { formatDate } from '@webinfo-net/shared';
import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableCellNumber,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getPlatformContext } from '@/lib/data/platform-context';
import { listPlatformSubscriptions } from '@/lib/data/subscription-repository';
import { presentSubscriptionStatus, subscriptionBadgeVariant } from '@/lib/subscription';

export const metadata: Metadata = {
  title: 'Subscriptions — Platform administration',
  description: 'Every agency on a plan, where it stands and what it is paying.',
};

/**
 * Every subscription on the platform.
 *
 * The list is sorted so the agencies that need attention come first: the
 * lapsed, then the overdue, then those about to lapse, then everyone else.
 * An administrator opening this page should see the problem at the top.
 */
export default async function AdminSubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; search?: string }>;
}) {
  const context = await getPlatformContext();
  const { status, search } = await searchParams;

  const subscriptions = await listPlatformSubscriptions({
    status: status ?? 'all',
    search: search || undefined,
  });

  return (
    <AdminFrame
      context={context}
      title="Subscriptions"
      subtitle="Every agency that subscribes, and where it stands."
    >
      <div className="rounded-2xl border border-ink-200/80 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Agency</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Period ends</TableHead>
              <TableHead className="text-right">Monthly</TableHead>
              <TableHead className="text-right">Annual</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {subscriptions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-ink-500">
                  No agency matches that filter.
                </TableCell>
              </TableRow>
            ) : (
              subscriptions.map((subscription) => {
                const presentation = presentSubscriptionStatus(subscription.status);

                return (
                  <TableRow key={subscription.id}>
                    <TableCell>
                      <span className="font-semibold text-ink-900">{subscription.agencyName}</span>
                      {subscription.scheduledChange ? (
                        <span className="block text-[12px] text-ink-500">
                          Moving to {subscription.scheduledChange.planCode}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {subscription.planName}
                      <span className="block text-[12px] text-ink-500">
                        {subscription.billingCycle === 'annual' ? 'Annual' : 'Monthly'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={subscriptionBadgeVariant(presentation.tone)}>
                        {presentation.label}
                      </Badge>
                      {subscription.hasOutstandingInvoice ? (
                        <span className="mt-1 block text-[12px] text-ink-500">Invoice unpaid</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(subscription.currentPeriodEnd)}
                      <span className="block text-[12px] text-ink-500">
                        {subscription.daysRemaining > 0
                          ? `${subscription.daysRemaining} days left`
                          : 'Ended'}
                      </span>
                    </TableCell>
                    <TableCellNumber>
                      {subscription.monthlyValue.toLocaleString('en-UG')}
                    </TableCellNumber>
                    <TableCellNumber>{subscription.amount.toLocaleString('en-UG')}</TableCellNumber>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </AdminFrame>
  );
}
