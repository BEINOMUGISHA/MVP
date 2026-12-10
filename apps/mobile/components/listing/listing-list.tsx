import { Link } from 'expo-router';
import { View } from 'react-native';
import type { ListingSummary } from '@webinfo-net/shared/catalogue';

import { PropertyCard } from '@/components/property/property-card';
import { Text } from '@/components/ui/text';

/**
 * A vertical list of listings.
 *
 * Each card opens the listing's own screen, so the phone and the website
 * arrive at the same place by the same gesture.
 */
export function ListingList({
  listings,
  footerSpace = 16,
}: {
  listings: readonly ListingSummary[];
  footerSpace?: number;
}) {
  return (
    <View className="gap-3" style={{ paddingBottom: footerSpace }}>
      {listings.map((listing, index) => (
        <Link key={listing.id} href={`/property/${listing.slug}`} asChild>
          <PropertyCard listing={listing} entranceDelay={Math.min(index, 8) * 45} />
        </Link>
      ))}
    </View>
  );
}

/**
 * A horizontal rail of listings.
 *
 * The rail is for the short lists — the featured properties, the recently
 * added ones — where a person is offered a taste rather than a search.
 */
export function ListingRail({ listings }: { listings: readonly ListingSummary[] }) {
  return (
    <View className="-mx-4">
      <View className="flex-row gap-3 px-4">
        {listings.map((listing, index) => (
          <Link key={listing.id} href={`/property/${listing.slug}`} asChild>
            <View className="w-64">
              <PropertyCard listing={listing} entranceDelay={Math.min(index, 8) * 45} />
            </View>
          </Link>
        ))}
      </View>
    </View>
  );
}

/**
 * A label for a group of listings, with a link to the full list.
 */
export function ListingSectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: { label: string; href: string };
}) {
  return (
    <View className="gap-1">
      <View className="flex-row items-center justify-between gap-3">
        <Text className="text-lg font-semibold text-foreground">{title}</Text>
        {action ? (
          <Link href={action.href}>
            <Text className="text-sm font-medium text-primary">{action.label}</Text>
          </Link>
        ) : null}
      </View>
      {description ? <Text className="text-sm text-muted-foreground">{description}</Text> : null}
    </View>
  );
}
