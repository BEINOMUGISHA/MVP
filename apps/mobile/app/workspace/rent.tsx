import { Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import { listExpiringLeases, listLeases } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The rent roll.
 *
 * What each lease earns, how often it is collected, and when the lease ends
 * — the last of which is the thing a manager needs to act on first.
 */
export default function WorkspaceRentScreen() {
  const leases = useAgencyData((agencyId) => listLeases(agencyId));
  const expiring = useAgencyData((agencyId) => listExpiringLeases(agencyId, 90));

  const monthly = (leases.data ?? []).reduce((sum, lease) => {
    if (lease.paymentPeriod === 'monthly') return sum + lease.rentAmount;
    if (lease.paymentPeriod === 'quarterly') return sum + lease.rentAmount / 3;

    return sum;
  }, 0);

  return (
    <WorkspaceScreen title="Rent" subtitle="What your leases earn.">
      {leases.loading ? <LoadingState label="Loading the rent roll…" /> : null}
      {leases.error ? <ErrorState message={leases.error} onRetry={leases.reload} /> : null}

      {leases.data && leases.data.length > 0 ? (
        <>
          <Card>
            <CardContent className="gap-1">
              <CardRow>
                <Caption>Monthly income</Caption>
                <Text className="text-lg font-bold text-primary">{formatCurrency(monthly)}</Text>
              </CardRow>
              <CardRow>
                <Caption>Leases</Caption>
                <Text className="text-sm text-foreground">{leases.data.length}</Text>
              </CardRow>
              <CardRow>
                <Caption>Ending within 90 days</Caption>
                <Text className="text-sm text-foreground">{(expiring.data ?? []).length}</Text>
              </CardRow>
            </CardContent>
          </Card>

          <View className="gap-2">
            {leases.data.map((lease) => (
              <Card key={lease.id}>
                <CardContent className="gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="flex-1 text-sm font-semibold text-foreground">
                      {lease.propertyTitle ?? 'A property'}
                    </Text>
                    <Badge tone={lease.status === 'active' ? 'success' : 'neutral'}>
                      {lease.status}
                    </Badge>
                  </View>
                  {lease.tenantName ? <Caption>{lease.tenantName}</Caption> : null}
                  <CardRow>
                    <Caption>Rent</Caption>
                    <Text className="text-sm text-foreground">
                      {formatCurrency(lease.rentAmount)}
                      {lease.paymentPeriod ? ` / ${lease.paymentPeriod}` : ''}
                    </Text>
                  </CardRow>
                  <CardRow>
                    <Caption>Ends</Caption>
                    <Text className="text-sm text-foreground">{formatDate(lease.endDate)}</Text>
                  </CardRow>
                </CardContent>
              </Card>
            ))}
          </View>
        </>
      ) : null}

      {leases.data && leases.data.length === 0 ? (
        <EmptyState
          title="No rent roll yet"
          description="The rent roll is built from your leases."
        />
      ) : null}
    </WorkspaceScreen>
  );
}
