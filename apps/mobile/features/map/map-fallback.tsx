import { ScrollView, Text, View } from 'react-native';
import { Link } from 'expo-router';
import type { MapListing } from '@webinfo-net/shared/catalogue';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle } from '@/components/ui/text';
import { formatPrice } from '@/lib/format';

/**
 * What is shown when there is no map to draw.
 *
 * Two things can stop a map being drawn: the build has no Google Maps key,
 * and the platform has no Google Maps at all — the browser has neither the
 * native map view nor the markers that go on it. Neither is a reason to show
 * a customer an empty grid, so the listings are listed instead and each one
 * still opens its own details.
 */
export interface MapFallbackProps {
  /** The listings the map would have shown. */
  pins: MapListing[];
  /** Why there is no map, in words a customer can read. */
  reason: string;
}

export function MapFallback({ pins, reason }: MapFallbackProps) {
  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <Card>
          <CardContent className="items-center gap-3 py-10">
            <View className="size-14 items-center justify-center rounded-full bg-accent">
              <Text className="text-lg">📍</Text>
            </View>
            <SectionTitle className="text-center">The map is not available</SectionTitle>
            <Caption className="text-center">{reason}</Caption>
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
