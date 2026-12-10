import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import type { ViewProps } from 'react-native';
import { twMerge } from 'tailwind-merge';
import { Feather } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import type { ListingSummary } from '@webinfo-net/shared/catalogue';

import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { colors } from '@/lib/colors';
import { listingFacts, listingLocation, listingPrice, propertyTypeName } from '@/lib/format';
import { mediaUrl } from '@/lib/media';

export interface PropertyCardProps extends Omit<ViewProps, 'children'> {
  /** The listing the card shows. */
  listing: ListingSummary;
  /** Whether the card is the one being compared. */
  selected?: boolean;
  /** Milliseconds to wait before the card arrives. */
  entranceDelay?: number;
}

/**
 * A listing, as it appears in a list.
 *
 * The card takes the same listing the website takes, and it is put together
 * by the same mapping, so the phone cannot drift from the site: a listing
 * whose title, price or photo is wrong on the phone is wrong on the site too.
 */
export function PropertyCard({
  listing,
  selected = false,
  entranceDelay = 0,
  className,
  ...props
}: PropertyCardProps) {
  const photo = mediaUrl(listing.imageUrls[0]);
  const facts = listingFacts(listing);
  const reduced = usePrefersReducedMotion();

  const card = (
    <View
      className={twMerge(
        'overflow-hidden rounded-xl border border-border bg-card shadow-sm',
        selected ? 'border-primary' : undefined,
        className,
      )}
      {...props}
    >
      <View className="aspect-[16/10] w-full overflow-hidden bg-surface-subtle">
        {photo ? (
          <Image
            source={{ uri: photo }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            transition={150}
            accessibilityLabel={listing.title}
          />
        ) : (
          <View className="flex-1 items-center justify-center gap-1">
            <Feather name="image" size={20} color={colors.muted} />
            <Text className="text-xs text-muted-foreground">No photo yet</Text>
          </View>
        )}
      </View>

      <View className="gap-2 p-4">
        <View className="flex-row items-start justify-between gap-2">
          <Text className="flex-1 text-base font-semibold text-foreground">{listing.title}</Text>
          {listing.isVerified ? (
            <Feather name="check-circle" size={16} color={colors.success} />
          ) : null}
        </View>

        <Text className="text-sm text-muted-foreground">{listingLocation(listing)}</Text>

        <View className="flex-row items-center gap-2">
          <Text className="text-base font-semibold text-primary">{listingPrice(listing)}</Text>
          <Badge>{propertyTypeName(listing.propertyType)}</Badge>
        </View>

        {facts ? <Text className="text-sm text-muted-foreground">{facts}</Text> : null}
      </View>
    </View>
  );

  /*
   * The card arrives with the rest of the row rather than appearing on its
   * own, so a list reads as a sequence instead of a wall.
   */
  if (reduced || entranceDelay <= 0) {
    return card;
  }

  return (
    <Animated.View entering={FadeInDown.duration(280).delay(entranceDelay)} style={styles.wrapper}>
      {card}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'stretch',
  },
});
