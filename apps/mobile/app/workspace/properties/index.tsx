import { Link } from 'expo-router';
import { Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency } from '@/lib/format';
import { listInventory } from '@/lib/workspace';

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

      <Link href="/workspace/properties/new" asChild>
        <Button>
          <Text className="font-medium text-primary-foreground">Publish a new listing</Text>
        </Button>
      </Link>
    </WorkspaceScreen>
  );
}
