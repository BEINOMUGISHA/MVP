import { Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import { listTenants } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The tenants on the agency's leases.
 *
 * The balance beside each tenant is what they owe, which is the number that
 * decides whether a lease is healthy.
 */
export default function WorkspaceTenantsScreen() {
  const tenants = useAgencyData((agencyId) => listTenants(agencyId));

  return (
    <WorkspaceScreen title="Tenants" subtitle="The people living in your agency's properties.">
      {tenants.loading ? <LoadingState label="Loading your tenants…" /> : null}
      {tenants.error ? <ErrorState message={tenants.error} onRetry={tenants.reload} /> : null}

      {tenants.data && tenants.data.length > 0 ? (
        <View className="gap-2">
          {tenants.data.map((tenant) => (
            <Card key={tenant.id}>
              <CardContent className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-sm font-semibold text-foreground">
                    {tenant.fullName}
                  </Text>
                  {tenant.leaseStatus ? <Badge>{tenant.leaseStatus}</Badge> : null}
                </View>
                {tenant.propertyTitle ? <Caption>{tenant.propertyTitle}</Caption> : null}
                {tenant.phone ? <Caption>{tenant.phone}</Caption> : null}
                {tenant.rentAmount ? (
                  <Caption>
                    Rent {formatCurrency(tenant.rentAmount)} ·{' '}
                    {tenant.startDate ? formatDate(tenant.startDate) : '—'}
                    {tenant.endDate ? ` – ${formatDate(tenant.endDate)}` : ''}
                  </Caption>
                ) : null}
                {tenant.balance ? (
                  <Text className="text-sm font-semibold text-destructive">
                    {formatCurrency(tenant.balance)} outstanding
                  </Text>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {tenants.data && tenants.data.length === 0 ? (
        <EmptyState title="No tenants yet" description="A tenant appears once a lease is signed." />
      ) : null}
    </WorkspaceScreen>
  );
}
