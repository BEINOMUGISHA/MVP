import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { Link, useLocalSearchParams, usePathname, useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import {
  describeResultSummary,
  formatCurrency,
  parseListingFilters,
  SORT_OPTIONS,
} from '@webinfo-net/shared';
import type { ListingFilters, ListingSummary } from '@webinfo-net/shared/catalogue';

import { PropertyCard } from '@/components/property/property-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PullToRefresh } from '@/components/ui/refresh';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Text, Caption } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { getListings, saveSearch } from '@/lib/catalogue';
import { colors } from '@/lib/colors';
import { useSession } from '@/providers/session-provider';

import { FilterSheet } from './filter-sheet';

/**
 * The search screen.
 *
 * It is the Explore tab and the `/listings` route at the same time, because
 * they are the same screen: the tab is how a person starts a search, and the
 * route is what a shared link opens.
 *
 * The filters are read from the query string with the same parser the website
 * uses, so a link written on one platform opens the same results on the
 * other.
 */
export function ExploreView() {
  const params = useLocalSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { signedIn } = useSession();
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // The parameters are read into a key so the memo below has a simple
  // dependency — the lint rule is right that a complex expression in the
  // dependency list cannot be checked statically.
  const paramsKey = JSON.stringify(params);

  const filters = useMemo(
    () => parseListingFilters(toQueryParams(params)),
    // The parameters are the only thing the filters depend on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paramsKey],
  );

  const [applied, setApplied] = useState<ListingFilters>(filters);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [searchText, setSearchText] = useState(filters.search ?? '');
  const [page, setPage] = useState<ListingSummary[]>([]);
  const [pageInfo, setPageInfo] = useState<{ cursor: string | null; isDone: boolean } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  const appliedKey = JSON.stringify(applied);

  const results = useAsync(async () => {
    const first = await getListings({ ...applied, limit: 12 });

    return first;
  }, [appliedKey]);

  const loadMore = useCallback(async () => {
    const cursor = pageInfo?.cursor ?? results.data?.continueCursor ?? null;
    const isDone = pageInfo?.isDone ?? results.data?.isDone ?? true;
    if (!cursor || isDone || loadingMore) return;

    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const next = await getListings({ ...applied, limit: 12 }, cursor);
      setPage((current) => [...current, ...next.items]);
      setPageInfo({ cursor: next.continueCursor, isDone: next.isDone });
    } catch (error) {
      setLoadMoreError(
        error instanceof Error ? error.message : 'More properties could not be loaded.',
      );
    } finally {
      setLoadingMore(false);
    }
  }, [applied, loadingMore, pageInfo, results.data]);

  const resetPages = useCallback(() => {
    setPage([]);
    setPageInfo(null);
    setLoadMoreError(null);
  }, []);

  const summary = results.data ? describeResultSummary(applied, results.data.total) : '';

  const shown = [...(results.data?.items ?? []), ...page];
  const sort = applied.sort ?? 'newest';
  const activeFilterLabels = useMemo(() => {
    const labels: string[] = [];
    if (applied.search) labels.push(`Search: ${applied.search}`);
    if (applied.district) labels.push(applied.district);
    if (applied.city) labels.push(applied.city);
    if (applied.area) labels.push(applied.area);
    if (applied.transactionType) {
      labels.push(applied.transactionType === 'sale' ? 'For sale' : 'For rent');
    }
    if (applied.propertyType) labels.push(applied.propertyType.replaceAll('-', ' '));
    applied.propertyTypes?.forEach((type) => labels.push(type.replaceAll('-', ' ')));
    const minimum =
      applied.transactionType === 'sale'
        ? applied.minPrice
        : applied.transactionType === 'rent'
          ? applied.minRent
          : (applied.minPrice ?? applied.minRent);
    const maximum =
      applied.transactionType === 'sale'
        ? applied.maxPrice
        : applied.transactionType === 'rent'
          ? applied.maxRent
          : (applied.maxPrice ?? applied.maxRent);
    if (minimum !== undefined || maximum !== undefined) {
      labels.push(
        minimum !== undefined && maximum !== undefined
          ? `${formatCurrency(minimum)}–${formatCurrency(maximum)}`
          : minimum !== undefined
            ? `From ${formatCurrency(minimum)}`
            : `Up to ${formatCurrency(maximum)}`,
      );
    }
    if (applied.bedrooms !== undefined) labels.push(`${applied.bedrooms}+ bedrooms`);
    if (applied.bathrooms !== undefined) labels.push(`${applied.bathrooms}+ bathrooms`);
    if (applied.furnishing) labels.push(`${applied.furnishing.replaceAll('-', ' ')} furnishing`);
    applied.amenities?.forEach((amenity) => labels.push(amenity.replaceAll('-', ' ')));
    if (applied.verifiedOnly) labels.push('Verified only');
    if (applied.availableNow) labels.push('Available now');
    if (applied.sort && applied.sort !== 'newest') {
      labels.push(
        SORT_OPTIONS.find((option) => option.value === applied.sort)?.label ?? applied.sort,
      );
    }
    return [...new Set(labels)];
  }, [applied]);

  return (
    <Screen>
      <View className="flex-1 gap-3 p-4">
        {pathname !== '/listings' ? (
          <Text className="font-display text-[30px] leading-9 font-extrabold tracking-tight text-foreground">
            Explore
          </Text>
        ) : null}

        <View className="flex-row gap-2">
          <Input
            className="flex-1"
            placeholder="Search by title, area or district"
            value={searchText}
            onChangeText={setSearchText}
            returnKeyType="search"
            onSubmitEditing={() => {
              resetPages();
              setApplied({ ...applied, search: searchText || undefined });
            }}
          />
          <Button variant="outline" onPress={() => setSheetOpen(true)} accessibilityLabel="Filters">
            <Feather name="sliders" size={16} color={colors.foreground} />
            <Text className="font-medium text-foreground">
              Filters{activeFilterLabels.length ? ` · ${activeFilterLabels.length}` : ''}
            </Text>
          </Button>
          <Button
            variant="outline"
            onPress={() => router.push({ pathname: '/map', params: filtersToRouteParams(applied) })}
            accessibilityLabel="Map view"
          >
            <Feather name="map" size={16} color={colors.foreground} />
          </Button>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="max-h-10 flex-grow-0"
          contentContainerClassName="items-center gap-2 pr-2"
        >
          <Caption className="mr-1">Sort</Caption>
          {SORT_OPTIONS.map((option) => {
            const selected = sort === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  resetPages();
                  setApplied((current) => ({
                    ...current,
                    sort: option.value as ListingFilters['sort'],
                  }));
                }}
                className={
                  selected
                    ? 'rounded-full bg-primary px-3 py-1.5'
                    : 'rounded-full border border-border bg-background px-3 py-1.5'
                }
              >
                <Text
                  className={
                    selected
                      ? 'text-xs font-semibold text-primary-foreground'
                      : 'text-xs font-medium text-foreground'
                  }
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {activeFilterLabels.length > 0 ? (
          <View className="flex-row flex-wrap gap-2">
            {activeFilterLabels.map((label) => (
              <FilterChip key={label} label={label} />
            ))}
            <FilterChip
              label="Clear all"
              onPress={() => {
                setSearchText('');
                resetPages();
                setApplied({});
              }}
            />
          </View>
        ) : null}

        {results.loading ? (
          <LoadingState label="Searching the listings…" />
        ) : results.error ? (
          <ErrorState message={results.error} onRetry={results.reload} />
        ) : shown.length === 0 ? (
          <EmptyState
            title="No properties match those filters"
            description="Try a wider search, or clear the filters to see everything."
          />
        ) : (
          <FlatList
            className="flex-1"
            contentContainerClassName="gap-3 pb-10"
            data={shown}
            keyExtractor={(listing) => listing.id}
            renderItem={({ item, index }) => (
              <Link href={`/property/${item.slug}`} asChild>
                <PropertyCard listing={item} entranceDelay={Math.min(index, 8) * 45} />
              </Link>
            )}
            ListHeaderComponent={
              <View className="gap-2">
                <Caption className="pb-1">{summary}</Caption>
                {signedIn ? (
                  <View className="mb-2 flex-row items-center justify-between">
                    <Caption>{saveMessage ?? 'Save these filters for later.'}</Caption>
                    <Button
                      variant="outline"
                      size="sm"
                      onPress={async () => {
                        if (!results.data) return;
                        try {
                          await saveSearch(
                            'Saved property search',
                            applied as unknown as Record<string, unknown>,
                            results.data.total,
                          );
                          setSaveMessage('Search saved.');
                        } catch (error) {
                          setSaveMessage(
                            error instanceof Error ? error.message : 'Could not save search.',
                          );
                        }
                      }}
                    >
                      <Text className="font-medium text-foreground">Save search</Text>
                    </Button>
                  </View>
                ) : null}
              </View>
            }
            ListFooterComponent={
              <View className="gap-2 pt-2">
                {loadMoreError ? (
                  <Caption className="text-destructive">{loadMoreError}</Caption>
                ) : null}
                {!pageInfo?.isDone && !results.data?.isDone ? (
                  <Button variant="outline" onPress={() => void loadMore()} disabled={loadingMore}>
                    <Text className="font-medium text-foreground">
                      {loadingMore
                        ? 'Loading…'
                        : loadMoreError
                          ? 'Retry loading properties'
                          : 'Load more'}
                    </Text>
                  </Button>
                ) : null}
              </View>
            }
            onEndReached={() => void loadMore()}
            onEndReachedThreshold={0.6}
            initialNumToRender={4}
            maxToRenderPerBatch={4}
            updateCellsBatchingPeriod={40}
            windowSize={5}
            removeClippedSubviews
            refreshControl={
              <PullToRefresh
                refreshing={results.loading && results.data !== null}
                onRefresh={results.reload}
              />
            }
          />
        )}
      </View>

      <FilterSheet
        visible={sheetOpen}
        filters={applied}
        onClose={() => setSheetOpen(false)}
        onApply={(next) => {
          resetPages();
          setApplied(next);
        }}
      />
    </Screen>
  );
}

/**
 * A chip describing one of the filters in force.
 */
function FilterChip({ label, onPress }: { label: string; onPress?: () => void }) {
  const content = (
    <Text className="text-xs font-medium text-accent-foreground" suppressHighlighting>
      {onPress ? `${label} ✕` : label}
    </Text>
  );

  if (!onPress) {
    return <View className="rounded-full bg-accent px-3 py-1">{content}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="rounded-full bg-accent px-3 py-1"
    >
      <Text className="text-xs font-medium text-accent-foreground" suppressHighlighting>
        {label} ✕
      </Text>
    </Pressable>
  );
}

function filtersToRouteParams(filters: ListingFilters): Record<string, string | string[]> {
  const params: Record<string, string | string[]> = {};
  if (filters.district) params.district = filters.district;
  if (filters.city) params.city = filters.city;
  if (filters.area) params.area = filters.area;
  if (filters.propertyType) params.propertyType = filters.propertyType;
  if (filters.propertyTypes?.length) params.type = filters.propertyTypes;
  if (filters.transactionType) params.transactionType = filters.transactionType;
  if (filters.minPrice !== undefined) params.minPrice = String(filters.minPrice);
  if (filters.maxPrice !== undefined) params.maxPrice = String(filters.maxPrice);
  if (filters.minRent !== undefined) params.minRent = String(filters.minRent);
  if (filters.maxRent !== undefined) params.maxRent = String(filters.maxRent);
  if (filters.bedrooms !== undefined) params.bedrooms = String(filters.bedrooms);
  if (filters.bathrooms !== undefined) params.bathrooms = String(filters.bathrooms);
  if (filters.amenities?.length) params.amenity = filters.amenities;
  if (filters.furnishing) params.furnishing = filters.furnishing;
  if (filters.verifiedOnly) params.verified = 'true';
  if (filters.availableNow) params.available = 'now';
  if (filters.availableFrom !== undefined) params.availableFrom = String(filters.availableFrom);
  if (filters.search) params.search = filters.search;
  if (filters.sort) params.sort = filters.sort;
  if (filters.agencyId) params.agency = filters.agencyId;
  return params;
}

/**
 * The router's parameters, in the shape the shared parser reads.
 *
 * The router hands back a plain object rather than a query string, so it is
 * wrapped in the small interface the parser asks for.
 */
function toQueryParams(params: Record<string, string | string[] | undefined>) {
  const get = (name: string): string | null => {
    const value = params[name];
    if (Array.isArray(value)) return value[0] ?? null;
    return value ?? null;
  };

  const getAll = (name: string): string[] => {
    const value = params[name];
    if (Array.isArray(value)) return value;
    return value ? [value] : [];
  };

  return { get, getAll };
}
