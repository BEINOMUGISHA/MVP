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
import { getAgency, getAgencyListings } from '@/lib/catalogue';

/**
 * An agency's profile.
 *
 * The same profile the website shows: who they are, what they have listed,
 * who works there and how to reach them.
 */
export default function AgencyScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();

  const agency = useAsync(async () => {
    const profile = await getAgency(String(slug));

    if (!profile) return null;

    const listings = await getAgencyListings(profile.id, 24).catch(() => []);

    return { profile, listings };
  }, [slug]);

  if (agency.loading) {
    return (
      <Screen>
        <LoadingState label="Loading the agency…" />
      </Screen>
    );
  }

  if (agency.error) {
    return (
      <Screen>
        <ErrorState message={agency.error} onRetry={agency.reload} />
      </Screen>
    );
  }

  if (!agency.data) {
    return (
      <Screen>
        <EmptyState title="That agency could not be found" />
      </Screen>
    );
  }

  const { profile, listings } = agency.data;

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-2">
          <View className="flex-row items-center gap-2">
            <SectionTitle className="flex-1">{profile.name}</SectionTitle>
            {profile.isVerified ? <Badge tone="success">Verified</Badge> : null}
          </View>
          {profile.district ? <Caption>{profile.district}</Caption> : null}
          {profile.description ? (
            <Text className="text-sm text-muted-foreground">{profile.description}</Text>
          ) : null}
        </View>

        <Card>
          <CardContent className="gap-1">
            <CardRow>
              <Caption>Listings</Caption>
              <Text className="text-sm text-foreground">{profile.listingCount}</Text>
            </CardRow>
            <CardRow>
              <Caption>Agents</Caption>
              <Text className="text-sm text-foreground">{profile.agentCount}</Text>
            </CardRow>
            <CardRow>
              <Caption>Commission rate</Caption>
              <Text className="text-sm text-foreground">{profile.commissionRate}%</Text>
            </CardRow>
            {profile.contactPhone ? (
              <CardRow>
                <Caption>Phone</Caption>
                <Text className="text-sm text-foreground">{profile.contactPhone}</Text>
              </CardRow>
            ) : null}
            {profile.contactEmail ? (
              <CardRow>
                <Caption>Email</Caption>
                <Text className="text-sm text-foreground">{profile.contactEmail}</Text>
              </CardRow>
            ) : null}
            {profile.address ? (
              <CardRow>
                <Caption>Address</Caption>
                <Text className="text-sm text-foreground">{profile.address}</Text>
              </CardRow>
            ) : null}
          </CardContent>
        </Card>

        {profile.agents.length > 0 ? (
          <View className="gap-2">
            <SectionTitle>Their team</SectionTitle>
            {profile.agents.map((agent) => (
              <Link key={agent.id} href={`/agents/${agent.id}`} asChild>
                <Card>
                  <CardContent className="gap-1">
                    <View className="flex-row items-center gap-2">
                      <Text className="flex-1 text-sm font-semibold text-foreground">
                        {agent.name}
                      </Text>
                      {agent.isVerified ? <Badge tone="success">Verified</Badge> : null}
                    </View>
                    <Caption>{agent.title ?? 'Agent'}</Caption>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </View>
        ) : null}

        <View className="gap-3">
          <SectionTitle>Their listings</SectionTitle>
          {listings.length > 0 ? (
            <ListingList listings={listings} />
          ) : (
            <EmptyState title="No live listings right now" />
          )}
        </View>

        <Link href="/contact" asChild>
          <Button variant="outline">
            <Text className="font-medium text-foreground">Ask this agency a question</Text>
          </Button>
        </Link>
      </ScrollView>
    </Screen>
  );
}
