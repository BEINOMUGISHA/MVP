import { Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import { listLeases } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's leases.
 *
 * Each lease shows the rent, the term and the deposit — the three things a
 * manager is asked about.
 */
export default function WorkspaceLeasesScreen() {
  const leases = useAgencyData((agencyId) => listLeases(agencyId));

  return (
    <WorkspaceScreen title="Leases" subtitle="Every agreement your agency holds.">
      {leases.loading ? <LoadingState label="Loading your leases…" /> : null}
      {leases.error ? <ErrorState message={leases.error} onRetry={leases.reload} /> : null}

      {leases.data && leases.data.length > 0 ? (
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
                {lease.securityDeposit ? (
                  <CardRow>
                    <Caption>Deposit</Caption>
                    <Text className="text-sm text-foreground">
                      {formatCurrency(lease.securityDeposit)}
                    </Text>
                  </CardRow>
                ) : null}
                <CardRow>
                  <Caption>Term</Caption>
                  <Text className="text-sm text-foreground">
                    {formatDate(lease.startDate)} – {formatDate(lease.endDate)}
                  </Text>
                </CardRow>
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {leases.data && leases.data.length === 0 ? (
        <EmptyState
          title="No leases yet"
          description="A lease is created when a tenant signs for one of your properties."
        />
      ) : null}
    </WorkspaceScreen>
  );
}
