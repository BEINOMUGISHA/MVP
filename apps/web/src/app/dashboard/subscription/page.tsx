import { CalendarClock, Wallet } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { AppShell } from '@/components/layout/app-shell';
import { BillingHistory } from '@/components/subscription/billing-history';
import { PaymentForm } from '@/components/subscription/payment-form';
import { RenewalNotice } from '@/components/subscription/renewal-notice';
import { SubscriptionActions } from '@/components/subscription/subscription-actions';
import { StartTrialOptions } from '@/components/subscription/start-trial-options';
import { SubscriptionSummaryCard, UsagePanel } from '@/components/subscription/usage-panel';
import { EmptyState } from '@/components/ui/states';
import {
  getSubscriptionOverview,
  listPlanOptions,
  listSubscriptionEvents,
  listSubscriptionInvoices,
  listSubscriptionPayments,
} from '@/lib/data/subscription-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';

export const metadata: Metadata = {
  title: 'Subscription — WEB INFO-NET',
  description: 'Your agency’s plan, what it costs, what it allows and how much of it you use.',
};

/**
 * The subscription screen.
 *
 * It answers four questions in the order an agency asks them: what am I on,
 * what does it cost, what does it let me do, and how close am I to the edge.
 *
 * When the subscription has lapsed the screen leads with the renewal, because
 * that is the one thing the agency has to act on. The agency's data is never
 * in question — it is all still there, and it is all still readable.
 */
export default async function SubscriptionPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Subscription"
      subtitle={context.agency?.name}
      requirePermission="subscription:manage"
    >
      <SubscriptionBody context={context} />
    </AgencyGate>
  );
}

/** The subscription body. */
async function SubscriptionBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const [overview, options, invoices, payments, events] = await Promise.all([
    getSubscriptionOverview(agencyId),
    listPlanOptions(agencyId),
    listSubscriptionInvoices(agencyId),
    listSubscriptionPayments(agencyId),
    listSubscriptionEvents(agencyId),
  ]);

  return (
    <AppShell
      title="Subscription"
      subtitle={agency.name}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        {!overview?.subscription ? (
          <>
            <EmptyState
              icon={Wallet}
              layout="page"
              title="Your agency is not on a plan yet"
              description="Choose a plan to start your configured free trial. Everything already in your account stays exactly where it is."
            />
            <StartTrialOptions agencyId={agencyId} options={options} />
          </>
        ) : null}

        {overview && !overview.access.canWrite ? (
          <RenewalNotice
            agencyId={agencyId}
            reason={overview.access.reason}
            message={
              overview.access.reason === 'no-subscription'
                ? 'Choose a plan to let your agency publish, invite your team and run its portfolio.'
                : overview.access.reason === 'payment-due'
                  ? 'Your payment is due. Settle it to keep working.'
                  : overview.access.reason === 'grace-period'
                    ? 'Your plan has lapsed and your grace period is running.'
                    : overview.access.reason === 'cancelled'
                      ? 'Your subscription has been cancelled.'
                      : 'Your subscription has expired.'
            }
            gracePeriodEndsAt={overview.access.gracePeriodEndsAt}
            canRenew={overview.access.reason !== 'no-subscription'}
          />
        ) : null}

        {overview?.subscription ? (
          <SubscriptionSummaryCard
            planName={overview.subscription.planName}
            planCode={overview.subscription.planCode}
            status={overview.access.status}
            billingCycle={overview.subscription.billingCycle}
            amount={overview.subscription.amount}
            currency={overview.subscription.currency}
            currentPeriodStart={overview.subscription.currentPeriodStart}
            currentPeriodEnd={overview.subscription.currentPeriodEnd}
            trialEndsAt={overview.subscription.trialEndsAt}
            isTrialing={overview.access.status === 'trialing'}
            gracePeriodEndsAt={overview.access.gracePeriodEndsAt}
            renewalCount={overview.subscription.renewalCount}
            lastPaymentAt={overview.subscription.lastPaymentAt}
            daysRemaining={overview.daysRemaining}
          />
        ) : null}

        {overview?.subscription?.scheduledChange ? (
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-600/30 bg-emerald-50/60 p-5">
            <CalendarClock className="mt-0.5 size-5 shrink-0 text-emerald-700" aria-hidden />
            <div>
              <p className="font-display text-[15px] font-bold text-ink-900">
                Moving to {overview.subscription.scheduledChange.planCode} at the end of this period
              </p>
              <p className="mt-1 text-[13px] text-ink-600">
                Your current allowances stay until then, so nothing you rely on is taken away
                mid-period.
              </p>
            </div>
          </div>
        ) : null}

        <UsagePanel usage={overview?.usage ?? null} />

        {overview?.subscription ? (
          <SubscriptionActions
            agencyId={agencyId}
            options={options}
            currentPlanCode={overview.subscription.planCode}
            currentCapabilities={overview.subscription.capabilities}
            canCancel={overview.access.status !== 'cancelled'}
            cancelledAtPeriodEnd={overview.subscription.cancelAtPeriodEnd}
          />
        ) : null}

        {overview?.subscription ? (
          <PaymentForm subscriptionId={overview.subscription.id} invoices={invoices} />
        ) : null}

        <BillingHistory invoices={invoices} payments={payments} events={events} />
      </div>
    </AppShell>
  );
}
