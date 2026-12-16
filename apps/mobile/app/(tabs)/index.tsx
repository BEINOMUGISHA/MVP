import { Link } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { ListingRail, ListingSectionHeader } from '@/components/listing/listing-list';
import { CategoryTile, LocationTile } from '@/components/listing/tiles';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PullToRefresh } from '@/components/ui/refresh';
import { Screen } from '@/components/ui/screen';
import { Stat, StatRow } from '@/components/ui/layout';
import { CountUp } from '@/components/motion';
import { Text, Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { useAsync } from '@/hooks/use-async';
import { colors } from '@/lib/colors';
import {
  getAgencies,
  getFeaturedListings,
  getPopularLocations,
  getPropertyCategories,
  getPublicStats,
  getRecentListings,
} from '@/lib/catalogue';
import { useLocale } from '@/providers/locale-provider';
import { readCache, writeCache } from '@/lib/offline-cache';

/**
 * The home screen.
 *
 * It offers the same five things the website's home page offers: the
 * featured properties, the numbers, the recently added properties, the
 * popular locations and the property categories — and it reads them from the
 * same place, so the phone is never a day behind the site.
 */
async function loadHomeData() {
  const [featured, recent, locations, agencies, stats, categories] = await Promise.all([
    getFeaturedListings(6),
    getRecentListings(3),
    getPopularLocations(6),
    getAgencies({ verifiedOnly: true, limit: 3 }),
    getPublicStats(),
    getPropertyCategories(),
  ]);

  return { featured, recent, locations, agencies, stats, categories };
}

export default function HomeScreen() {
  const { t } = useLocale();
  const home = useAsync(async () => {
    try {
      const result = await loadHomeData();
      await writeCache('mobile-home', result);
      return result;
    } catch (error) {
      const cached = await readCache<Awaited<ReturnType<typeof loadHomeData>>>('mobile-home');
      if (cached) return cached;
      throw error;
    }
  }, []);

  if (home.loading) {
    return (
      <Screen>
        <LoadingState label={t('listingsLoading')} />
      </Screen>
    );
  }

  if (home.error || !home.data) {
    return (
      <Screen>
        <ErrorState message={home.error ?? t('listingsLoadError')} onRetry={home.reload} />
      </Screen>
    );
  }

  const { featured, recent, locations, agencies, stats, categories } = home.data;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-6 p-4 pb-10"
        refreshControl={
          <PullToRefresh refreshing={home.loading && home.data !== null} onRefresh={home.reload} />
        }
      >
        <View className="gap-1">
          <Text className="text-2xl font-bold text-foreground">WEB INFO-NET</Text>
          <Caption>Property agency and management, across Uganda.</Caption>
        </View>

        <View className="flex-row gap-3">
          <Link href="/listings" asChild>
            <Button className="flex-1">
              <Text className="font-medium text-primary-foreground">{t('browse')}</Text>
            </Button>
          </Link>
          <Link href="/map" asChild>
            <Button variant="outline" className="flex-1">
              <Feather name="map" size={15} color={colors.foreground} />
              <Text className="font-medium text-foreground">{t('map')}</Text>
            </Button>
          </Link>
        </View>

        <View className="gap-3">
          <ListingSectionHeader
            title={t('featuredProperties')}
            description="Listings our team has checked and chosen."
            action={{ label: t('seeAll'), href: '/listings?sort=featured' }}
          />
          {featured.length > 0 ? (
            <ListingRail listings={featured} />
          ) : (
            <EmptyState title="Featured listings are being prepared" />
          )}
        </View>

        <StatRow>
          <Stat>
            <CountUp
              value={stats.districts}
              suffix="+"
              className="text-xl font-bold text-foreground"
            />
            <Caption>{t('districtsCovered')}</Caption>
          </Stat>
          <Stat>
            <CountUp value={stats.listings} className="text-xl font-bold text-foreground" />
            <Caption>{t('liveListings')}</Caption>
          </Stat>
        </StatRow>
        <StatRow>
          <Stat>
            <CountUp value={stats.agencies} className="text-xl font-bold text-foreground" />
            <Caption>{t('partnerAgencies')}</Caption>
          </Stat>
          <Stat>
            <CountUp value={stats.agents} className="text-xl font-bold text-foreground" />
            <Caption>{t('agentsOnPlatform')}</Caption>
          </Stat>
        </StatRow>

        <View className="gap-3">
          <ListingSectionHeader
            title={t('recentlyAdded')}
            action={{ label: t('seeAll'), href: '/listings' }}
          />
          {recent.length > 0 ? (
            <ListingRail listings={recent} />
          ) : (
            <EmptyState title="No listings yet" />
          )}
        </View>

        <View className="gap-3">
          <ListingSectionHeader title={t('popularLocations')} />
          <View className="gap-2">
            {locations.map((location) => (
              <LocationTile key={`${location.name}-${location.district}`} location={location} />
            ))}
          </View>
        </View>

        <View className="gap-3">
          <ListingSectionHeader title={t('propertyCategories')} />
          <View className="gap-3">
            {categories.map((category) => (
              <CategoryTile key={category.type} category={category} />
            ))}
          </View>
        </View>

        <View className="gap-3">
          <ListingSectionHeader
            title={t('verifiedAgencies')}
            action={{ label: t('seeAll'), href: '/agencies' }}
          />
          {agencies.map((agency) => (
            <Link key={agency.id} href={`/agency/${agency.slug}`} asChild>
              <Card>
                <CardContent className="gap-1">
                  <Text className="text-base font-semibold text-foreground">{agency.name}</Text>
                  <Caption>
                    {agency.district} · {agency.listingCount} listings
                  </Caption>
                </CardContent>
              </Card>
            </Link>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
