import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { useLocalSearchParams } from 'expo-router';
import type { ListingFilters, MapListing } from '@webinfo-net/shared/catalogue';

import { Caption } from '@/components/ui/text';
import { Screen } from '@/components/ui/screen';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { useAsync } from '@/hooks/use-async';
import { getMapListings } from '@/lib/catalogue';
import { formatPrice } from '@/lib/format';

/**
 * The map of the listings.
 *
 * The pins are approximate — the backend moves every pin a few hundred
 * metres so that a map of every published home is not something the public
 * is owed — and the exact position of a listing is released only to a
 * customer who holds a confirmed viewing. The phone plots what the backend
 * returns and decides nothing itself.
 */

/** The whole of Uganda, which is what the website's map shows. */
const UGANDA = {
  latitude: 1.35,
  longitude: 32.3,
  latitudeDelta: 6.5,
  longitudeDelta: 6.5,
};

export default function MapScreen() {
  const params = useLocalSearchParams<{ propertyType?: string; transactionType?: string }>();

  const [selected, setSelected] = useState<MapListing | null>(null);

  const filters = useMemo<ListingFilters>(
    () => ({
      propertyType: params.propertyType as ListingFilters['propertyType'],
      transactionType: params.transactionType as ListingFilters['transactionType'],
    }),
    [params.propertyType, params.transactionType],
  );

  const listings = useAsync(
    () => getMapListings({ north: 4.3, south: -1.6, east: 35.1, west: 29.5 }, filters),
    [params.propertyType, params.transactionType],
  );

  if (listings.loading) {
    return (
      <Screen>
        <LoadingState label="Loading the map…" />
      </Screen>
    );
  }

  if (listings.error) {
    return (
      <Screen>
        <ErrorState message={listings.error} onRetry={listings.reload} />
      </Screen>
    );
  }

  const pins = listings.data ?? [];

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
