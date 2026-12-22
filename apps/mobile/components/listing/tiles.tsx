import { Link } from 'expo-router';
import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import type { PopularLocation, PropertyCategory } from '@webinfo-net/shared/catalogue';

import { Text } from '@/components/ui/text';
import { colors } from '@/lib/colors';
import { mediaUrl, optimizedMediaUrl } from '@/lib/media';
import { OptimizedImage } from '@/components/ui/optimized-image';
import { useImagePreferences } from '@/providers/image-preferences-provider';

/**
 * One of the property categories on the home screen.
 *
 * The category opens the search narrowed to that type, which is the same
 * thing the website's category tile does.
 */
export function CategoryTile({ category }: { category: PropertyCategory }) {
  const { dataSaver } = useImagePreferences();
  const image = mediaUrl(category.imageUrl);
  return (
    <Link href={`/listings?propertyType=${category.type}`} asChild>
      <View className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <View className="aspect-[16/9] w-full overflow-hidden bg-surface-subtle">
          <OptimizedImage
            source={optimizedMediaUrl(image, dataSaver ? 414 : 640) ?? image ?? ''}
            fallbackSource={image}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            accessibilityLabel={category.label}
          />
        </View>
        <View className="gap-1 p-3">
          <Text className="text-sm font-semibold text-foreground">{category.label}</Text>
          <Text className="text-xs text-muted-foreground" numberOfLines={2}>
            {category.description}
          </Text>
        </View>
      </View>
    </Link>
  );
}

/**
 * One of the neighbourhoods with the most listings.
 */
export function LocationTile({ location }: { location: PopularLocation }) {
  return (
    <Link href={`/listings?area=${encodeURIComponent(location.name)}`} asChild>
      <View className="flex-row items-center gap-2 rounded-lg border border-border bg-card px-3 py-2.5">
        <Feather name="map-pin" size={14} color={colors.brand} />
        <View className="flex-1">
          <Text className="text-sm font-medium text-foreground">{location.name}</Text>
          <Text className="text-xs text-muted-foreground">{location.district}</Text>
        </View>
        <Text className="text-xs text-muted-foreground">{location.listingCount}</Text>
      </View>
    </Link>
  );
}
