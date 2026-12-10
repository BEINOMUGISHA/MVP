import { useState } from 'react';
import { Pressable, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import type { MapListing } from '@webinfo-net/shared/catalogue';

import { Text, Caption } from '@/components/ui/text';
import { Screen } from '@/components/ui/screen';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { MapFallback } from '@/features/map/map-fallback';
import { useMapListings } from '@/features/map/use-map-listings';
import { formatPrice } from '@/lib/format';

/**
 * The map of the listings, on a phone.
 *
 * The pins are approximate — the backend moves every pin a few hundred
 * metres so that a map of every published home is not something the public
 * is owed — and the exact position of a listing is released only to a
 * customer who holds a confirmed viewing. The phone plots what the backend
 * returns and decides nothing itself.
 *
 * ## The key
 *
 * Google Maps on Android needs an API key, and a deployment without one
 * still has to work. The website replaces the map with a panel saying so and
 * the listings beside it; the phone does the same, because a blank grid with
 * "authorization failure" is not a thing to show a customer.
 *
 * This file is the phone's version of the map. The browser cannot draw one —
 * `react-native-maps` has a browser map view but no browser marker — so
 * `map.tsx` is the version the browser gets, and it lists the listings
 * instead.
 */

/** The whole of Uganda, which is what the website's map shows. */
const UGANDA = {
  latitude: 1.35,
  longitude: 32.3,
  latitudeDelta: 6.5,
  longitudeDelta: 6.5,
};

/**
 * The Google Maps key, if one is configured.
 *
 * The key is public by nature — it is in the bundle, and Google restricts
 * it by the application it is allowed to serve — so it is an `EXPO_PUBLIC_*`
 * value like the others.
 */
function googleMapsKey(): string | undefined {
  const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

  return key && key.length > 0 ? key : undefined;
}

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
        <MapView
          provider={PROVIDER_GOOGLE}
          style={{ flex: 1 }}
          initialRegion={UGANDA}
          showsUserLocation={false}
        >
          {pins.map((pin) => (
            <Marker
              key={pin.id}
              coordinate={{ latitude: pin.latitude, longitude: pin.longitude }}
              title={pin.title}
              description={formatPrice(pin.price ?? pin.rentAmount)}
              onPress={() => setSelected(pin)}
            />
          ))}
        </MapView>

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
