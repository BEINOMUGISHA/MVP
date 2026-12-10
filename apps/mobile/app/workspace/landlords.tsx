import { View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Text, Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatRelativeTime } from '@/lib/format';
import { listLandlords } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's landlords.
 *
 * The people whose properties the agency manages.
 */
export default function WorkspaceLandlordsScreen() {
  const landlords = useAgencyData((agencyId) => listLandlords(agencyId));

  return (
    <WorkspaceScreen title="Landlords" subtitle="The people whose properties you manage.">
      {landlords.loading ? <LoadingState label="Loading the landlords…" /> : null}
      {landlords.error ? <ErrorState message={landlords.error} onRetry={landlords.reload} /> : null}

      {landlords.data && landlords.data.length > 0 ? (
        <View className="gap-2">
          {landlords.data.map((landlord) => (
            <Card key={landlord.id}>
              <CardContent className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-sm font-semibold text-foreground">
                    {landlord.fullName}
                  </Text>
                  {landlord.isVerified ? <Badge tone="success">Verified</Badge> : null}
                </View>
                {landlord.phone ? <Caption>{landlord.phone}</Caption> : null}
                {landlord.email ? <Caption>{landlord.email}</Caption> : null}
                <Caption>
                  {landlord.propertyCount ?? 0} properties · {landlord.activeLeaseCount ?? 0} active
                  leases
                </Caption>
                <Caption>With the agency since {formatRelativeTime(landlord.createdAt)}</Caption>
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {landlords.data && landlords.data.length === 0 ? (
        <EmptyState
          title="No landlords yet"
          description="A landlord appears when the agency starts managing a property for them."
        />
      ) : null}
    </WorkspaceScreen>
  );
}
