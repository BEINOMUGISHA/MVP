import { Image } from 'expo-image';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Feather } from '@expo/vector-icons';

import { PressableScale } from '@/components/motion';
import { colors } from '@/lib/colors';
import { mediaUrl } from '@/lib/media';

/**
 * The photographs of a listing.
 *
 * The gallery scrolls sideways, the way a gallery is expected to, and the dots
 * underneath say how many photographs there are — so a person who cannot see
 * the pictures knows there are more of them.
 */
export function PropertyGallery({ urls, title }: { urls: readonly string[]; title: string }) {
  const photos = urls.map((url) => mediaUrl(url)).filter((url): url is string => Boolean(url));
  const [index, setIndex] = useState(0);

  if (photos.length === 0) {
    return (
      <View className="aspect-[4/3] w-full items-center justify-center gap-1 bg-surface-subtle">
        <Feather name="image" size={24} color={colors.muted} />
        <Text className="text-sm text-muted-foreground">No photographs yet</Text>
      </View>
    );
  }

  return (
    <View className="gap-2">
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          const width = event.nativeEvent.layoutMeasurement.width;
          if (width <= 0) return;

          setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
        }}
      >
        {photos.map((photo) => (
          <Image
            key={photo}
            source={{ uri: photo }}
            style={{ width: 400, height: 300 }}
            contentFit="cover"
            transition={150}
            accessibilityLabel={title}
          />
        ))}
      </ScrollView>

      {photos.length > 1 ? (
        <View className="flex-row justify-center gap-1.5">
          {photos.map((photo, position) => (
            <PressableScale
              key={photo}
              accessibilityRole="button"
              accessibilityLabel={`Show photograph ${position + 1}`}
              onPress={() => setIndex(position)}
              className={
                position === index
                  ? 'h-1.5 w-4 rounded-full bg-primary'
                  : 'h-1.5 w-1.5 rounded-full bg-border'
              }
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
