import { StyleSheet, View } from 'react-native';
import type { ViewProps } from 'react-native';
import { twMerge } from 'tailwind-merge';
import Feather from '@expo/vector-icons/Feather';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AMENITY_LABELS, formatRelativeTime } from '@webinfo-net/shared';
import type { ListingSummary } from '@webinfo-net/shared/catalogue';

import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { colors } from '@/lib/colors';
import { listingFacts, listingLocation, listingPrice, propertyTypeName } from '@/lib/format';
import { mediaUrl, optimizedMediaUrl } from '@/lib/media';
import { useImagePreferences } from '@/providers/image-preferences-provider';
import { OptimizedImage } from '@/components/ui/optimized-image';

const APP_STARTED_AT = Date.now();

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
  const thumbnail = mediaUrl(listing.imageThumbnailUrls?.[0]);
  const { dataSaver } = useImagePreferences();
  const cardPhoto = optimizedMediaUrl(photo, dataSaver ? 414 : 640);
  const facts = listingFacts(listing);
  const recentlyAdded =
    APP_STARTED_AT - (listing.publishedAt ?? listing.createdAt) < 7 * 24 * 60 * 60 * 1000;
  const area = listing.sizeSqm ?? listing.plotSizeSqm;
  const amenities = listing.amenities.slice(0, 3).map((amenity) => AMENITY_LABELS[amenity]);
  const reduced = usePrefersReducedMotion();

  const card = (
    <View
      className={twMerge(
        'overflow-hidden rounded-2xl border border-border bg-card shadow-sm',
        selected ? 'border-primary' : undefined,
        className,
      )}
      {...props}
    >
      <View className="relative aspect-[16/10] w-full overflow-hidden bg-surface-subtle">
        {photo ? (
          <OptimizedImage
            source={cardPhoto ?? photo}
            fallbackSource={photo}
            placeholderSource={thumbnail && thumbnail !== photo ? { uri: thumbnail } : undefined}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            priority={entranceDelay === 0 ? 'high' : 'normal'}
            recyclingKey={`${listing.id}:${photo}`}
            accessibilityLabel={listing.title}
          />
        ) : (
          <View className="flex-1 items-center justify-center gap-1">
            <Feather name="image" size={20} color={colors.muted} />
            <Text className="text-xs text-muted-foreground">No photo yet</Text>
          </View>
        )}
        <View className="absolute left-3 top-3 flex-row items-center gap-2">
          {listing.isVerified ? (
            <View className="flex-row items-center gap-1 rounded-full bg-emerald-900/90 px-2.5 py-1">
              <Feather name="shield" size={11} color="white" />
              <Text className="text-[10px] font-bold uppercase tracking-wider text-white">
                Verified
              </Text>
            </View>
          ) : null}
          {recentlyAdded ? (
            <View className="rounded-full bg-gold-500 px-2.5 py-1">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-emerald-950">
                New
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View className="flex-1 gap-3 p-4">
        <Text
          className="font-display text-base font-bold leading-6 text-foreground"
          numberOfLines={2}
        >
          {listing.title}
        </Text>

        <View className="flex-row items-center gap-1.5">
          <Feather name="map-pin" size={13} color={colors.muted} />
          <Text className="flex-1 text-[13px] text-muted-foreground" numberOfLines={1}>
            {listingLocation(listing)}
          </Text>
        </View>

        <View>
          <Text className="font-display text-lg font-extrabold leading-6 text-primary">
            {listingPrice(listing)}
          </Text>
        </View>

        <View className="flex-row flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3">
          {listing.bedrooms > 0 ? (
            <Fact
              icon="home"
              label={`${listing.bedrooms} ${listing.bedrooms === 1 ? 'bed' : 'beds'}`}
            />
          ) : null}
          {listing.bathrooms > 0 ? (
            <Fact
              icon="droplet"
              label={`${listing.bathrooms} ${listing.bathrooms === 1 ? 'bath' : 'baths'}`}
            />
          ) : null}
          {area ? <Fact icon="maximize-2" label={`${area} m²`} /> : null}
          {!listing.bedrooms && !listing.bathrooms && !area && facts ? (
            <Text className="text-[13px] text-muted-foreground">{facts}</Text>
          ) : null}
        </View>

        <View className="flex-row flex-wrap gap-1.5">
          <Badge tone="brand">{propertyTypeName(listing.propertyType)}</Badge>
          {amenities.slice(0, 2).map((amenity) => (
            <Badge key={amenity} tone="neutral">
              {amenity}
            </Badge>
          ))}
        </View>

        {listing.agency ? (
          <View className="mt-auto flex-row items-center justify-between gap-2 border-t border-border pt-3">
            <View className="flex-1 flex-row items-center gap-2">
              <View className="h-7 w-7 items-center justify-center rounded-full bg-accent">
                <Text className="text-[10px] font-bold uppercase text-accent-foreground">
                  {listing.agency.name.slice(0, 2)}
                </Text>
              </View>
              <Text className="flex-1 text-xs font-semibold text-foreground" numberOfLines={1}>
                {listing.agency.name}
              </Text>
              {listing.agency.isVerified ? (
                <Feather name="check-circle" size={13} color={colors.success} />
              ) : null}
            </View>
            <Text className="text-[11px] text-muted-foreground">
              {formatRelativeTime(listing.publishedAt ?? listing.createdAt)}
            </Text>
          </View>
        ) : null}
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

function Fact({
  icon,
  label,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
}) {
  return (
    <View className="flex-row items-center gap-1.5">
      <Feather name={icon} size={14} color={colors.muted} />
      <Text className="text-[13px] font-medium text-ink-600">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'stretch',
  },
});
