import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { MapListing } from '@webinfo-net/shared/catalogue';

import { Caption } from '@/components/ui/text';
import { Screen } from '@/components/ui/screen';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { MapFallback } from '@/features/map/map-fallback';
import ViewingMap from '@/features/map/viewing-map';
import { useMapListings } from '@/features/map/use-map-listings';
import { formatPrice } from '@/lib/format';

/**
 * The map of the listings.
 *
 * The pins are approximate — the backend moves every pin a few hundred
 * metres so that a map of every published home is not something the public
 * is owed — and the exact position of a listing is released only to a
 * customer who holds a confirmed viewing. The phone plots what the backend
 * returns and decides nothing itself.
 *
 * ## The key
 *
 * Google Maps on a phone needs an API key, and a build without one still has
 * to work. The website replaces the map with a panel saying so and the
 * listings beside it; the phone does the same, because a blank grid with
 * "authorization failure" is not a thing to show a customer.
 *
 * ## The map itself
 *
 * The map is drawn by `ViewingMap`, which uses the native Maps SDK on a
 * handset and the Maps JavaScript API in a browser. Both draw the same pins,
 * so the phone and the website look like one product.
 */
export default function MapScreen() {
  const { pins, loading, error, reload } = useMapListings();
  const [selected, setSelected] = useState<MapListing | null>(null);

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

  /** The Google Maps key, if one is configured. */
  function googleMapsKey(): string | undefined {
    const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
    return key && key.length > 0 ? key : undefined;
  }

  if (!googleMapsKey()) {
    return (
      <MapFallback
        pins={pins}
        reason="This build has no Google Maps key configured, so there is no map to draw. The listings are still all here, and each one shows its own details."
      />
    );
  }

  return (
    <Screen className="flex-1">
      <View className="flex-1">
        <ViewingMap
          pins={pins.map((pin) => ({
            id: pin.id,
            latitude: pin.latitude,
            longitude: pin.longitude,
            title: pin.title,
          }))}
          onPinPress={(id) => setSelected(pins.find((pin) => pin.id === id) ?? null)}
          className="flex-1"
        />

        {selected ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelected(null)}
            className="absolute bottom-4 left-4 right-4 rounded-xl border border-border bg-card p-4 shadow-lg"
          >
            <Text className="text-base font-semibold text-foreground">{selected.title}</Text>
            <Caption>
              {selected.bedrooms} bed · {selected.bathrooms} bath ·{' '}
              {formatPrice(selected.price ?? selected.rentAmount)}
            </Caption>
            <Caption className="mt-1">
              The pin is approximate — the exact position is released to a customer with a confirmed
              viewing.
            </Caption>
          </Pressable>
        ) : (
          <View className="absolute bottom-4 left-4 right-4 rounded-xl bg-card p-3 shadow-lg">
            <Caption>
              {pins.length} listings on the map. Tap a pin to see the property. The pins are
              approximate.
            </Caption>
          </View>
        )}
      </View>
    </Screen>
  );
}
