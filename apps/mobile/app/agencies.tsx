import { Link, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { getAgencies } from '@/lib/catalogue';

/**
 * The agency directory.
 *
 * It lists the agencies that publish on the platform, the way the website's
 * directory does, and it takes the same filters — a search term and a
 * district — so the two can be used interchangeably.
 */
export default function AgenciesScreen() {
  const params = useLocalSearchParams<{ search?: string; district?: string }>();

  const agencies = useAsync(
    () =>
      getAgencies({
        search: params.search,
        district: params.district,
        limit: 60,
      }),
    [params.search, params.district],
  );

  if (agencies.loading) {
    return (
      <Screen>
        <LoadingState label="Loading the agencies…" />
      </Screen>
    );
  }

  if (agencies.error) {
    return (
      <Screen>
        <ErrorState message={agencies.error} onRetry={agencies.reload} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <SectionTitle>Agencies</SectionTitle>
          <Caption>Every listing on the platform is published by a named agency.</Caption>
        </View>

        {agencies.data && agencies.data.length > 0 ? (
          <View className="gap-3">
            {agencies.data.map((agency) => (
              <Link key={agency.id} href={`/agencies/${agency.slug}`} asChild>
                <Card>
                  <CardContent className="gap-1">
                    <View className="flex-row items-center gap-2">
                      <Text className="flex-1 text-base font-semibold text-foreground">
                        {agency.name}
                      </Text>
                      {agency.isVerified ? <Badge tone="success">Verified</Badge> : null}
                    </View>
                    <Caption>
                      {agency.district} · {agency.listingCount} listings · {agency.agentCount}{' '}
                      agents
                    </Caption>
                    {agency.description ? (
                      <Text className="text-sm text-muted-foreground" numberOfLines={3}>
                        {agency.description}
                      </Text>
                    ) : null}
                  </CardContent>
                </Card>
              </Link>
            ))}
          </View>
        ) : (
          <EmptyState
            title="No agencies match that search"
            description="Try a different district, or clear the filters to see every agency."
          />
        )}
      </ScrollView>
    </Screen>
  );
}
