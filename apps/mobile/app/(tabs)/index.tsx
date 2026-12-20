import { Link, useRouter } from 'expo-router';
import HeroImage from '../../assets/hero-01.webp';
import { ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useState } from 'react';

import { ListingRail, ListingSectionHeader } from '@/components/listing/listing-list';
import { OptimizedImage } from '@/components/ui/optimized-image';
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
  const router = useRouter();
  const [search, setSearch] = useState('');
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
        contentContainerClassName="gap-7 pb-10"
        refreshControl={
          <PullToRefresh refreshing={home.loading && home.data !== null} onRefresh={home.reload} />
        }
      >
        <View className="relative overflow-hidden bg-emerald-950 px-5 pb-6 pt-8">
          <OptimizedImage
            source={HeroImage}
            contentFit="cover"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
            priority="high"
            cachePolicy="memory"
            accessibilityLabel="Homes in Uganda"
          />
          <View className="absolute inset-0 bg-emerald-950/80" />

          <View className="mb-5 self-start flex-row items-center gap-2 rounded-full border border-gold-400/40 bg-emerald-950/50 px-3 py-2">
            <Feather name="star" size={14} color="#e0b65e" />
            <Text className="text-xs font-semibold text-gold-200">
              Uganda’s property marketplace
            </Text>
          </View>
          <Text className="max-w-sm font-display text-[34px] font-extrabold leading-[39px] tracking-tight text-white">
            Find a place that feels like yours.
          </Text>
          <Text className="mt-3 max-w-sm text-sm leading-6 text-emerald-50/90">
            Discover exceptional properties, explore every detail and book physical viewings
            effortlessly.
          </Text>

          <View className="mt-5 flex-row flex-wrap gap-x-4 gap-y-2">
            {[
              'Free to browse',
              'Real photographs',
              'Verified agencies',
              'Shillings, not dollars',
            ].map((point) => (
              <View key={point} className="flex-row items-center gap-1.5">
                <Feather name="check-circle" size={13} color="#e0b65e" />
                <Text className="text-xs font-medium text-emerald-50/90">{point}</Text>
              </View>
            ))}
          </View>

          <View className="mt-6 rounded-2xl border border-white/70 bg-white p-3 shadow-lg">
            <View className="mb-2 flex-row items-center gap-2 px-1">
              <Feather name="map-pin" size={14} color={colors.brand} />
              <Caption className="font-bold uppercase tracking-widest">
                Find your next place
              </Caption>
            </View>
            <View className="flex-row gap-2">
              <View className="h-12 flex-1 flex-row items-center gap-2 rounded-xl border border-border bg-background px-3">
                <Feather name="search" size={16} color={colors.mutedForeground} />
                <TextInput
                  accessibilityLabel="Search properties"
                  value={search}
                  onChangeText={setSearch}
                  onSubmitEditing={() =>
                    router.push(
                      search.trim()
                        ? `/listings?search=${encodeURIComponent(search.trim())}`
                        : '/listings',
                    )
                  }
                  returnKeyType="search"
                  placeholder="Area, district or property"
                  placeholderTextColor={colors.mutedForeground}
                  className="min-w-0 flex-1 text-sm text-foreground"
                />
              </View>
              <Button
                className="h-12 min-h-12 rounded-xl bg-green-600 px-4"
                accessibilityLabel="Search listings"
                onPress={() =>
                  router.push(
                    search.trim()
                      ? `/listings?search=${encodeURIComponent(search.trim())}`
                      : '/listings',
                  )
                }
              >
                <Feather name="arrow-right" size={17} color="white" />
              </Button>
            </View>
            <Link href="/map" className="mt-3 self-start">
              <Text className="text-xs font-semibold text-primary">
                Explore properties on the map →
              </Text>
            </Link>
          </View>
        </View>

        <View className="gap-3 px-4">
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

        <StatRow className="px-4">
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
        <StatRow className="px-4">
          <Stat>
            <CountUp value={stats.agencies} className="text-xl font-bold text-foreground" />
            <Caption>{t('partnerAgencies')}</Caption>
          </Stat>
          <Stat>
            <CountUp value={stats.agents} className="text-xl font-bold text-foreground" />
            <Caption>{t('agentsOnPlatform')}</Caption>
          </Stat>
        </StatRow>

        <View className="gap-3 px-4">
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

        <View className="gap-3 px-4">
          <ListingSectionHeader title={t('popularLocations')} />
          <View className="gap-2">
            {locations.map((location) => (
              <LocationTile key={`${location.name}-${location.district}`} location={location} />
            ))}
          </View>
        </View>

        <View className="gap-3 px-4">
          <ListingSectionHeader title={t('propertyCategories')} />
          <View className="gap-3">
            {categories.map((category) => (
              <CategoryTile key={category.type} category={category} />
            ))}
          </View>
        </View>

        <View className="gap-3 px-4">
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
