import { Link } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { ListingList } from '@/components/listing/listing-list';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PullToRefresh } from '@/components/ui/refresh';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import {
  deleteSavedSearch,
  getRecentlyViewed,
  getSavedListings,
  getSavedSearches,
} from '@/lib/catalogue';
import { useSession } from '@/providers/session-provider';

/**
 * The saved listings.
 *
 * The saved list belongs to an account, so the screen says what is needed
 * when there is no account rather than showing an empty list that looks like
 * a fault.
 */
export default function SavedScreen() {
  const { signedIn, restoring } = useSession();

  const saved = useAsync(async () => {
    if (!signedIn) return null;

    return getSavedListings();
  }, [signedIn]);

  const recent = useAsync(async () => {
    if (!signedIn) return null;

    return getRecentlyViewed();
  }, [signedIn]);

  const searches = useAsync(async () => {
    if (!signedIn) return [];
    return getSavedSearches();
  }, [signedIn]);

  if (restoring) {
    return (
      <Screen>
        <LoadingState label="Checking your account…" />
      </Screen>
    );
  }

  if (!signedIn) {
    return (
      <Screen>
        <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4">
          <Text className="text-2xl font-bold text-foreground">Saved</Text>
          <Card>
            <CardContent className="gap-3">
              <SectionTitle>Sign in to save properties</SectionTitle>
              <Caption>
                The saved list belongs to your account, so it is there on every device you sign in
                on — and you can compare the properties you have saved.
              </Caption>
              <Link href="/sign-in" asChild>
                <Button>
                  <Text className="font-medium text-primary-foreground">Sign in</Text>
                </Button>
              </Link>
            </CardContent>
          </Card>
        </ScrollView>
      </Screen>
    );
  }

  if (saved.loading) {
    return (
      <Screen>
        <LoadingState label="Loading your saved properties…" />
      </Screen>
    );
  }

  if (saved.error) {
    return (
      <Screen>
        <ErrorState message={saved.error} onRetry={saved.reload} />
      </Screen>
    );
  }

  const listings = (saved.data ?? []).map((item) => item.property);
  const recentlyViewed = (recent.data ?? []).map((item) => item.property);

  return (
    <Screen>
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-4 p-4 pb-10"
        refreshControl={
          <PullToRefresh
            refreshing={saved.loading && saved.data !== null}
            onRefresh={() => {
              saved.reload();
              recent.reload();
            }}
          />
        }
      >
        <Text className="text-2xl font-bold text-foreground">Saved</Text>

        {listings.length > 0 ? (
          <ListingList listings={listings} />
        ) : (
          <EmptyState
            title="Nothing saved yet"
            description="Tap Save on a property and it will appear here."
            action={{ label: 'Browse the listings', onPress: () => undefined }}
          />
        )}

        {recentlyViewed.length > 0 ? (
          <View className="gap-2">
            <SectionTitle>Recently viewed</SectionTitle>
            <ListingList listings={recentlyViewed} />
          </View>
        ) : null}

        {searches.data && searches.data.length > 0 ? (
          <View className="gap-2">
            <SectionTitle>Saved searches</SectionTitle>
            {searches.data.map((search) => (
              <Card key={search._id}>
                <CardContent className="gap-2">
                  <Text className="font-semibold text-foreground">{search.name}</Text>
                  <Caption>{search.resultCount ?? 0} matching properties</Caption>
                  <View className="flex-row gap-2">
                    <Link
                      href={{
                        pathname: '/listings',
                        params: Object.fromEntries(
                          Object.entries(search.filters)
                            .filter(
                              (entry) =>
                                typeof entry[1] === 'string' || typeof entry[1] === 'number',
                            )
                            .map(([key, value]) => [key, String(value)]),
                        ),
                      }}
                      asChild
                    >
                      <Button variant="outline" className="flex-1">
                        <Text className="font-medium text-foreground">Run search</Text>
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      className="flex-1"
                      onPress={async () => {
                        await deleteSavedSearch(search._id).catch(() => undefined);
                        searches.reload();
                      }}
                    >
                      <Text className="font-medium text-foreground">Remove</Text>
                    </Button>
                  </View>
                </CardContent>
              </Card>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
