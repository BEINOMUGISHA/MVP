import { useMemo } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { parseListingFilters } from '@webinfo-net/shared';
import type { ListingFilters, MapListing } from '@webinfo-net/shared/catalogue';

import { useAsync } from '@/hooks/use-async';
import { getMapListings } from '@/lib/catalogue';

/** The bounds of Uganda, which is what the website's map shows. */
export const UGANDA_BOUNDS = { north: 4.3, south: -1.6, east: 35.1, west: 29.5 };

/**
 * The listings that belong on the map, and the state of the call that fetched
 * them.
 */
export interface MapListings {
  /** The pins the backend released, already filtered. */
  pins: MapListing[];
  /** Whether the call is still in flight. */
  loading: boolean;
  /** The message from a call that failed. */
  error: string | null;
  /** Run the call again. */
  reload: () => void;
}

/**
 * Load the listings that go on the map.
 *
 * The filters come from the query string, because the map is reached from the
 * same links as the website's map and those links carry the filters in the
 * address. The phone reads them the same way the website's parser does, so
 * one link works in both places.
 */
export function useMapListings(): MapListings {
  const params = useLocalSearchParams();
  const paramsKey = JSON.stringify(params);

  const filters = useMemo<ListingFilters>(
    () => parseListingFilters({
      get(name) {
        const value = params[name];
        return Array.isArray(value) ? value[0] ?? null : value ?? null;
      },
      getAll(name) {
        const value = params[name];
        return Array.isArray(value) ? value : value ? [value] : [];
      },
    }),
    // The router returns a plain object. Serializing it keeps the full filter set in sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paramsKey],
  );

  const listings = useAsync(
    () => getMapListings(UGANDA_BOUNDS, filters),
    [paramsKey],
  );

  return {
    pins: listings.data ?? [],
    loading: listings.loading,
    error: listings.error,
    reload: listings.reload,
  };
}
