import { Screen } from '@/components/ui/screen';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { MapFallback } from '@/features/map/map-fallback';
import { useMapListings } from '@/features/map/use-map-listings';

/**
 * The map of the listings, on the platforms that cannot draw one.
 *
 * The phone draws the map itself — see `map.native.tsx` — because Google Maps
 * on Android needs an API key and the browser has neither the native map view
 * nor the markers that go on it. This file is the fallback for every platform
 * that is not a phone: it loads the same listings and lists them.
 *
 * It deliberately imports no native module. A file like this one is loaded by
 * the route tree on every platform, so anything it imported would have to
 * work everywhere too — and a native map is exactly the thing that does not.
 */
export default function MapScreen() {
  const { pins, loading, error, reload } = useMapListings();

  if (loading) {
    return (
      <Screen>
        <LoadingState label="Loading the map…" />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen>
        <ErrorState message={error} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <MapFallback
      pins={pins}
      reason="This platform cannot draw a map, so the listings are here instead. Each one opens its own details."
    />
  );
}
