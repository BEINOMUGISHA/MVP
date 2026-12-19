import { View } from 'react-native';

import { MobileInAppPayment } from '@/components/payments/in-app-payment';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import { getSubscription, getUsage } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's subscription.
 *
 * The plan it is on, what that plan allows and how much of it has been
 * used — the numbers that decide whether it needs a bigger plan.
 */
export default function WorkspaceSubscriptionScreen() {
  const subscription = useAgencyData(async (agencyId) => {
    const [plan, usage] = await Promise.all([getSubscription(agencyId), getUsage(agencyId)]);

    return { plan, usage };
  });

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
        <Card>
          <CardContent>
            <SectionTitle>No subscription yet</SectionTitle>
            <Caption>Choose an agency plan on the website to start billing.</Caption>
          </CardContent>
        </Card>
      ) : null}
    </WorkspaceScreen>
  );
}
