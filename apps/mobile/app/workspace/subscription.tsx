import { useState } from 'react';
import { View } from 'react-native';

import { MobileInAppPayment } from '@/components/payments/in-app-payment';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import {
  getSubscription,
  getSubscriptionAccess,
  getSubscriptionOptions,
  getUsage,
  startSubscriptionTrial,
} from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's subscription.
 *
 * The plan it is on, what that plan allows and how much of it has been
 * used — the numbers that decide whether it needs a bigger plan.
 */
export default function WorkspaceSubscriptionScreen() {
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const subscription = useAgencyData(async (agencyId) => {
    const [plan, usage, access, options] = await Promise.all([
      getSubscription(agencyId),
      getUsage(agencyId),
      getSubscriptionAccess(agencyId),
      getSubscriptionOptions(agencyId),
    ]);

    return { agencyId, plan, usage, access, options };
  });

  const startTrial = async (agencyId: string, planCode: string) => {
    setBusyPlan(planCode);
    setActionError(null);
    try {
      await startSubscriptionTrial(agencyId, planCode);
      subscription.reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Could not start the free trial.');
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <WorkspaceScreen title="Subscription" subtitle="The plan your agency is on.">
      {subscription.loading ? <LoadingState label="Loading the subscription…" /> : null}
      {subscription.error ? (
        <ErrorState message={subscription.error} onRetry={subscription.reload} />
      ) : null}

      {subscription.data?.plan ? (
        <>
          <Card>
            <CardContent className="gap-1">
              <View className="flex-row items-center gap-2">
                <SectionTitle className="flex-1">{subscription.data.plan.planName}</SectionTitle>
                <Badge tone={subscription.data.plan.status === 'active' ? 'success' : 'warning'}>
                  {subscription.data.plan.status}
                </Badge>
              </View>
              {subscription.data.plan.price ? (
                <CardRow>
                  <Caption>Price</Caption>
                  <Text className="text-sm text-foreground">
                    {formatCurrency(subscription.data.plan.price)}
                  </Text>
                </CardRow>
              ) : null}
              {subscription.data.plan.renewsAt ? (
                <CardRow>
                  <Caption>Renews</Caption>
                  <Text className="text-sm text-foreground">
                    {formatDate(subscription.data.plan.renewsAt)}
                  </Text>
                </CardRow>
              ) : null}
              {subscription.data.plan.status === 'trialing' &&
              subscription.data.plan.trialEndsAt ? (
                <>
                  {subscription.data.plan.startedAt ? (
                    <CardRow>
                      <Caption>Trial started</Caption>
                      <Text className="text-sm text-foreground">
                        {formatDate(subscription.data.plan.startedAt)}
                      </Text>
                    </CardRow>
                  ) : null}
                  <CardRow>
                    <Caption>Free trial</Caption>
                    <Text className="text-sm text-foreground">
                      {subscription.data.access?.daysRemaining ?? 0} days left · ends{' '}
                      {formatDate(subscription.data.plan.trialEndsAt)}
                    </Text>
                  </CardRow>
                </>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-1">
              <SectionTitle>Usage</SectionTitle>
              <CardRow>
                <Caption>Listings</Caption>
                <Text className="text-sm text-foreground">
                  {subscription.data.usage.listings} of {subscription.data.usage.listingAllowance}
                </Text>
              </CardRow>
              <CardRow>
                <Caption>Agents</Caption>
                <Text className="text-sm text-foreground">
                  {subscription.data.usage.agents} of {subscription.data.usage.agentAllowance}
                </Text>
              </CardRow>
              <CardRow>
                <Caption>Storage</Caption>
                <Text className="text-sm text-foreground">
                  {subscription.data.usage.storageMb} MB of{' '}
                  {subscription.data.usage.storageAllowanceMb} MB
                </Text>
              </CardRow>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-3">
              <SectionTitle>Pay or renew your plan</SectionTitle>
              <Caption>
                We confirm the amount and payment status with the provider. A receipt is available as
                soon as the payment clears.
              </Caption>
              <MobileInAppPayment
                purpose="agency-subscription"
                relatedId={subscription.data.plan.id}
                amount={subscription.data.plan.price}
                currency={subscription.data.plan.currency ?? 'UGX'}
                label="Continue to secure payment"
                onSettled={() => subscription.reload()}
              />
            </CardContent>
          </Card>
        </>
      ) : subscription.data ? (
        <>
          <Card>
            <CardContent className="gap-2">
              <SectionTitle>Choose a plan for your free trial</SectionTitle>
              <Caption>No payment is due during the configured trial. The trial applies to your agency and its authorised team.</Caption>
              {actionError ? <Caption className="text-danger">{actionError}</Caption> : null}
            </CardContent>
          </Card>
          {subscription.data.options.map((option) => (
            <Card key={option.code}>
              <CardContent className="gap-3">
                <SectionTitle>{option.name}</SectionTitle>
                <Caption>{option.description}</Caption>
                <Text className="text-sm font-semibold text-foreground">
                  {formatCurrency(option.monthlyPrice)} / month after trial
                </Text>
                {option.features.map((feature) => (
                  <Text key={feature} className="text-sm text-muted-foreground">• {feature}</Text>
                ))}
                <Button
                  disabled={busyPlan !== null}
                  onPress={() => void startTrial(subscription.data!.agencyId, option.code)}
                >
                  <Text className="font-semibold text-primary-foreground">
                    {busyPlan === option.code
                      ? 'Starting trial…'
                      : `Start ${option.trialDays}-day free trial`}
                  </Text>
                </Button>
              </CardContent>
            </Card>
          ))}
        </>
      ) : null}
    </WorkspaceScreen>
  );
}
