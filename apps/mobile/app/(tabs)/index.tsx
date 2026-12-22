import { Link, useRouter } from 'expo-router';
import HeroImage from '../../assets/hero-01.webp';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';

import { ListingRail, ListingSectionHeader } from '@/components/listing/listing-list';
import { OptimizedImage } from '@/components/ui/optimized-image';
import { CategoryTile, LocationTile } from '@/components/listing/tiles';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PullToRefresh } from '@/components/ui/refresh';
import { Screen } from '@/components/ui/screen';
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
import { ViewingJourneySteps } from '@/features/viewings/viewing-journey-steps';
import {
  HomeFaqSection,
  HomeTestimonials,
  HomeValuePropositions,
} from '@/features/home/home-trust-sections';

type TransactionType = 'sale' | 'rent';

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

/** The property discovery home screen. */
export default function HomeScreen() {
  const { t } = useLocale();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [transactionType, setTransactionType] = useState<TransactionType>('sale');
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
  const submitSearch = () => {
    const query = search.trim();
    const searchParam = query ? `&search=${encodeURIComponent(query)}` : '';
    router.push(`/listings?transactionType=${transactionType}${searchParam}`);
  };

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-7 pb-10"
        refreshControl={
          <PullToRefresh refreshing={home.loading && home.data !== null} onRefresh={home.reload} />
        }
      >
        <View className="relative mx-4 mt-2 min-h-[430px] overflow-hidden rounded-[28px] bg-emerald-950">
          <OptimizedImage
            source={HeroImage}
            contentFit="cover"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
            priority="high"
            cachePolicy="memory"
            accessibilityLabel="Homes in Uganda"
          />
          <View className="absolute inset-0 bg-emerald-950/65" />

          <View className="flex-1 px-5 pb-5 pt-5">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2.5">
                <View className="h-10 w-10 items-center justify-center rounded-2xl bg-white/15">
                  <Feather name="home" size={19} color="white" />
                </View>
                <View>
                  <Text className="text-sm font-extrabold tracking-wide text-white">
                    WEB INFO-NET
                  </Text>
                  <Text className="text-[11px] font-medium text-emerald-50/80">
                    Homes across Uganda
                  </Text>
                </View>
              </View>
              <Link href="/(tabs)/profile" asChild>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open your profile"
                  className="h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/10"
                >
                  <Feather name="user" size={18} color="white" />
                </Pressable>
              </Link>
            </View>

            <View className="mt-8 max-w-sm gap-2">
              <View className="self-start flex-row items-center gap-1.5 rounded-full border border-gold-300/40 bg-black/15 px-3 py-1.5">
                <Feather name="shield" size={12} color="#e8c270" />
                <Text className="text-[11px] font-semibold text-gold-100">
                  Trusted homes. Better moves.
                </Text>
              </View>
              <Text className="font-display text-[34px] font-extrabold leading-[39px] tracking-tight text-white">
                Find a place that feels like yours.
              </Text>
              <Text className="max-w-xs text-sm leading-5 text-emerald-50/90">
                Browse verified properties, compare your options and book a viewing with ease.
              </Text>
            </View>

            <View className="mt-auto pt-6">
              <View className="rounded-[22px] bg-white p-3.5 shadow-xl">
                <View className="mb-2 flex-row items-center justify-between px-1">
                  <Caption className="font-bold uppercase tracking-widest">
                    Find your next place
                  </Caption>
                  <Link href="/map" asChild>
                    <Pressable
                      accessibilityRole="link"
                      className="flex-row items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1.5"
                    >
                      <Feather name="map" size={12} color={colors.brand} />
                      <Text className="text-xs font-semibold text-primary">Map</Text>
                    </Pressable>
                  </Link>
                </View>

                <View className="flex-row gap-2">
                  <View className="h-12 min-w-0 flex-1 flex-row items-center gap-2 rounded-xl border border-border bg-background px-3">
                    <Feather name="search" size={16} color={colors.mutedForeground} />
                    <TextInput
                      accessibilityLabel="Search properties by area or district"
                      value={search}
                      onChangeText={setSearch}
                      onSubmitEditing={submitSearch}
                      returnKeyType="search"
                      placeholder="Area, district or property"
                      placeholderTextColor={colors.mutedForeground}
                      className="min-w-0 flex-1 text-sm text-foreground"
                    />
                  </View>
                  <Button
                    className="h-12 min-h-12 rounded-xl bg-green-700 px-4"
                    accessibilityLabel="Search properties"
                    onPress={submitSearch}
                  >
                    <Feather name="arrow-right" size={17} color="white" />
                  </Button>
                </View>

                <View
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Property purpose"
                  className="mt-3 flex-row gap-2"
                >
                  {(
                    [
                      ['sale', 'Buy a home'],
                      ['rent', 'Rent a home'],
                    ] as const
                  ).map(([value, label]) => {
                    const selected = transactionType === value;
                    return (
                      <Pressable
                        key={value}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => setTransactionType(value)}
                        className={
                          selected
                            ? 'flex-1 items-center rounded-xl bg-emerald-950 px-3 py-2.5'
                            : 'flex-1 items-center rounded-xl bg-surface-subtle px-3 py-2.5'
                        }
                      >
                        <Text
                          className={
                            selected
                              ? 'text-xs font-bold text-white'
                              : 'text-xs font-semibold text-foreground'
                          }
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>
        </View>

        <View className="gap-3 px-4">
          <ListingSectionHeader
            title={t('featuredProperties')}
            description="Handpicked homes and land worth a closer look."
            action={{ label: t('seeAll'), href: '/listings?sort=featured' }}
          />
          {featured.length > 0 ? (
            <ListingRail listings={featured} />
          ) : (
            <EmptyState title="Featured listings are being prepared" />
          )}
        </View>

        <View className="flex-row flex-wrap border-y border-border bg-card px-3 py-5">
          <View className="w-1/2 gap-1.5 px-2 py-2">
            <CountUp
              value={stats.districts}
              suffix="+"
              className="font-display text-2xl font-extrabold text-primary"
            />
            <Caption>Districts covered</Caption>
          </View>
          <View className="w-1/2 gap-1.5 px-2 py-2">
            <CountUp
              value={stats.listings}
              className="font-display text-2xl font-extrabold text-primary"
            />
            <Caption>Live listings</Caption>
          </View>
          <View className="w-1/2 gap-1.5 px-2 py-2">
            <CountUp
              value={stats.agencies}
              className="font-display text-2xl font-extrabold text-primary"
            />
            <Caption>Partner agencies</Caption>
          </View>
          <View className="w-1/2 gap-1.5 px-2 py-2">
            <CountUp
              value={stats.agents}
              className="font-display text-2xl font-extrabold text-primary"
            />
            <Caption>Agents on the platform</Caption>
          </View>
        </View>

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
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-4"
            contentContainerClassName="gap-2 px-4"
          >
            {locations.map((location) => (
              <View key={`${location.name}-${location.district}`} className="w-48">
                <LocationTile location={location} />
              </View>
            ))}
          </ScrollView>
        </View>

        <View className="gap-3 px-4">
          <ListingSectionHeader title="Property categories" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-4"
            contentContainerClassName="gap-3 px-4"
          >
            {categories.map((category) => (
              <View key={category.type} className="w-44">
                <CategoryTile category={category} />
              </View>
            ))}
          </ScrollView>
        </View>

        <ViewingJourneySteps />

        <HomeValuePropositions />

        <View className="gap-3 px-4">
          <ListingSectionHeader
            title={t('verifiedAgencies')}
            action={{ label: t('seeAll'), href: '/agencies' }}
          />
          {agencies.map((agency) => (
            <Link key={agency.id} href={`/agencies/${agency.slug}`} asChild>
              <Card>
                <CardContent className="flex-row items-center gap-3 p-4">
                  <View className="h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50">
                    <Feather name="briefcase" size={18} color={colors.brand} />
                  </View>
                  <View className="min-w-0 flex-1 gap-1">
                    <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
                      {agency.name}
                    </Text>
                    <Caption>
                      {agency.district} · {agency.listingCount} listings
                    </Caption>
                  </View>
                  <Feather name="arrow-up-right" size={16} color={colors.mutedForeground} />
                </CardContent>
              </Card>
            </Link>
          ))}
        </View>

        <HomeTestimonials />
        <HomeFaqSection />
      </ScrollView>
    </SafeAreaView>
  );
}
