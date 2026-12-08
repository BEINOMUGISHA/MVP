import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Link, useLocalSearchParams } from 'expo-router';
import type { ListingFilters, MapListing } from '@webinfo-net/shared/catalogue';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { Caption, SectionTitle } from '@/components/ui/text';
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
 *
 * ## The key
 *
 * Google Maps on Android needs an API key, and a deployment without one
 * still has to work. The website replaces the map with a panel saying so and
 * the listings beside it; the phone does the same, because a blank grid with
 * "authorization failure" is not a thing to show a customer.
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
  const apiKey = googleMapsKey();

  if (!apiKey) {
    return (
      <Screen>
        <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
          <Card>
            <CardContent className="items-center gap-3 py-10">
              <View className="size-14 items-center justify-center rounded-full bg-accent">
                <Text className="text-lg">📍</Text>
              </View>
              <SectionTitle className="text-center">The map is not available</SectionTitle>
              <Caption className="text-center">
                This build has no Google Maps key configured, so there is no map to draw. The
                listings are still all here, and each one shows its own details.
              </Caption>
              <Link href="/listings" asChild>
                <Button variant="outline">
                  <Text className="font-medium text-foreground">Browse all listings</Text>
                </Button>
              </Link>
            </CardContent>
          </Card>

          {pins.map((pin) => (
            <Link key={pin.id} href={`/property/${pin.slug ?? pin.id}`} asChild>
              <Card>
                <CardContent className="gap-1">
                  <Text className="text-base font-semibold text-foreground">{pin.title}</Text>
                  <Caption>
                    {pin.bedrooms} bed · {pin.bathrooms} bath ·{' '}
                    {formatPrice(pin.price ?? pin.rentAmount)}
                  </Caption>
                </CardContent>
              </Card>
            </Link>
          ))}
        </ScrollView>
      </Screen>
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
