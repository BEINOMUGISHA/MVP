import { Link, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ListingList } from '@/components/listing/listing-list';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { getAgent, getAgentListings } from '@/lib/catalogue';

/**
 * An agent's profile.
 *
 * The same profile the website shows: who they are, what they have listed and
 * how to reach them.
 */
export default function AgentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const agent = useAsync(async () => {
    const profile = await getAgent(String(id));

    if (!profile) return null;

    const listings = await getAgentListings(profile.id, 24).catch(() => []);

    return { profile, listings };
  }, [id]);

  if (agent.loading) {
    return (
      <Screen>
        <LoadingState label="Loading the agent…" />
      </Screen>
    );
  }

  if (agent.error) {
    return (
      <Screen>
        <ErrorState message={agent.error} onRetry={agent.reload} />
      </Screen>
    );
  }

  if (!agent.data) {
    return (
      <Screen>
        <EmptyState title="That agent could not be found" />
      </Screen>
    );
  }

  const { profile, listings } = agent.data;

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-2">
          <View className="flex-row items-center gap-2">
            <SectionTitle className="flex-1">{profile.name}</SectionTitle>
            {profile.isVerified ? <Badge tone="success">Verified</Badge> : null}
          </View>
          {profile.title ? <Caption>{profile.title}</Caption> : null}
          <Caption>
            {profile.agencyName} · {profile.district}
          </Caption>
          {profile.bio ? (
            <Text className="text-sm text-muted-foreground">{profile.bio}</Text>
          ) : null}
        </View>

        <Card>
          <CardContent className="gap-1">
            <CardRow>
              <Caption>Listings</Caption>
              <Text className="text-sm text-foreground">{profile.listingCount}</Text>
            </CardRow>
            {profile.phone ? (
              <CardRow>
                <Caption>Phone</Caption>
                <Text className="text-sm text-foreground">{profile.phone}</Text>
              </CardRow>
            ) : null}
            {profile.email ? (
              <CardRow>
                <Caption>Email</Caption>
                <Text className="text-sm text-foreground">{profile.email}</Text>
              </CardRow>
            ) : null}
          </CardContent>
        </Card>

        <Link href={`/agencies/${profile.agencySlug}`} asChild>
          <Button variant="outline">
            <Text className="font-medium text-foreground">See {profile.agencyName}</Text>
          </Button>
        </Link>

        <View className="gap-3">
          <SectionTitle>Their listings</SectionTitle>
          {listings.length > 0 ? (
            <ListingList listings={listings} />
          ) : (
            <EmptyState title="No live listings right now" />
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
