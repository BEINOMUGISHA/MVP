import { Link } from 'expo-router';
import { View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Text, Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency } from '@/lib/format';
import { getWorkspace, listInventory } from '@/lib/workspace';
import { useAsync } from '@/hooks/use-async';
import { rolePermissions } from '@webinfo-net/business-logic';
import { AGENCY_ROLES, type AgencyRole } from '@webinfo-net/shared';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's inventory.
 *
 * Every listing the agency holds, including the drafts — because the draft is
 * the thing an agent is working on, and it is the one that is missing from
 * the public site.
 */
export default function WorkspacePropertiesScreen() {
  const inventory = useAgencyData((agencyId) => listInventory(agencyId));
  const workspace = useAsync(() => getWorkspace(), []);
  const agencyRole = workspace.data?.profile.agencyRole;
  const canCreateProperty =
    Boolean(agencyRole && AGENCY_ROLES.includes(agencyRole as AgencyRole)) &&
    rolePermissions(agencyRole as AgencyRole).includes('property:create');

  return (
    <WorkspaceScreen title="Properties" subtitle="Every listing your agency holds.">
      {inventory.loading ? <LoadingState label="Loading your listings…" /> : null}
      {inventory.error ? <ErrorState message={inventory.error} onRetry={inventory.reload} /> : null}

      {inventory.data && inventory.data.length > 0 ? (
        <View className="gap-2">
          {inventory.data.map((property) => (
            <Link key={property.id} href={`/workspace/properties/${property.id}`} asChild>
              <Card>
                <CardContent className="gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="flex-1 text-sm font-semibold text-foreground">
                      {property.title}
                    </Text>
                    <Badge tone={property.status === 'published' ? 'success' : 'neutral'}>
                      {property.status ?? 'draft'}
                    </Badge>
                  </View>
                  <Caption>
                    {property.area ?? property.district ?? 'Kampala'} ·{' '}
                    {formatCurrency(property.rentAmount ?? property.price ?? 0)}
                  </Caption>
                  <Caption>
                    {property.bedrooms} bed · {property.bathrooms} bath
                  </Caption>
                </CardContent>
              </Card>
            </Link>
          ))}
        </View>
      ) : null}

      {inventory.data && inventory.data.length === 0 ? (
        <EmptyState
          title="No listings yet"
          description="Publish your first listing and it will appear here and on the public site."
        />
      ) : null}

      {canCreateProperty ? (
        <Link href="/workspace/properties/new" asChild>
          <Button>
            <Text className="font-medium text-primary-foreground">Post a property</Text>
          </Button>
        </Link>
      ) : null}
    </WorkspaceScreen>
  );
}
