import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { describeResultSummary, parseListingFilters } from '@webinfo-net/shared';
import type { ListingFilters, ListingSummary } from '@webinfo-net/shared/catalogue';

import { ListingList } from '@/components/listing/listing-list';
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

  const appliedKey = JSON.stringify(applied);

  const results = useAsync(async () => {
    const first = await getListings({ ...applied, limit: 12 });

    return first;
  }, [appliedKey]);

  const loadMore = useCallback(async () => {
    if (!results.data || results.data.isDone) return;

    const next = await getListings(
      { ...applied, limit: 12 },
      results.data.continueCursor ?? undefined,
    );

    setPage((current) => [...current, ...next.items]);
  }, [applied, results.data]);

  const summary = results.data ? describeResultSummary(applied, results.data.total) : '';

  const shown = [...(results.data?.items ?? []), ...page];

  return (
    <Screen>
      <View className="flex-1 gap-3 p-4">
        <Text className="font-display text-[30px] leading-9 font-extrabold tracking-tight text-foreground">
          Explore
        </Text>

        <View className="flex-row gap-2">
          <Input
            className="flex-1"
            placeholder="Search by title, area or district"
            value={searchText}
            onChangeText={setSearchText}
            returnKeyType="search"
            onSubmitEditing={() => setApplied({ ...applied, search: searchText || undefined })}
          />
          <Button variant="outline" onPress={() => setSheetOpen(true)} accessibilityLabel="Filters">
            <Feather name="sliders" size={16} color={colors.foreground} />
          </Button>
        </View>

        {applied.district || applied.propertyType || applied.transactionType || applied.bedrooms ? (
          <View className="flex-row flex-wrap gap-2">
            {applied.district ? <FilterChip label={applied.district} /> : null}
            {applied.propertyType ? <FilterChip label={applied.propertyType} /> : null}
            {applied.transactionType ? <FilterChip label={applied.transactionType} /> : null}
            {applied.bedrooms !== undefined ? (
              <FilterChip label={`${applied.bedrooms}+ beds`} />
            ) : null}
            <FilterChip
              label="Clear"
              onPress={() => {
                setSearchText('');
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
          <ScrollView
            className="flex-1"
            contentContainerClassName="pb-10"
            refreshControl={
              <PullToRefresh
                refreshing={results.loading && results.data !== null}
                onRefresh={results.reload}
              />
            }
          >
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
            <ListingList listings={shown} />
            {results.data && !results.data.isDone ? (
              <Button variant="outline" className="mt-3" onPress={loadMore}>
                <Text className="font-medium text-foreground">Load more</Text>
              </Button>
            ) : null}
          </ScrollView>
        )}
      </View>

      <FilterSheet
        visible={sheetOpen}
        filters={applied}
        onClose={() => setSheetOpen(false)}
        onApply={(next) => {
          setPage([]);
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
  return (
    <View className="rounded-full bg-accent px-3 py-1">
      <Text
        className="text-xs font-medium text-accent-foreground"
        onPress={onPress}
        suppressHighlighting
      >
        {onPress ? `${label} ✕` : label}
      </Text>
    </View>
  );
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
