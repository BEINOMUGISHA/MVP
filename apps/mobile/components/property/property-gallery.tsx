import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/ui/text';
import Feather from '@expo/vector-icons/Feather';

import { OptimizedImage } from '@/components/ui/optimized-image';
import { colors } from '@/lib/colors';
import { mediaUrl, optimizedMediaUrl } from '@/lib/media';
import { useImagePreferences } from '@/providers/image-preferences-provider';

/** A paged gallery that mounts only the active image and its neighbours. */
export function PropertyGallery({
  urls,
  thumbnailUrls,
  title,
  privateMedia = false,
}: {
  urls: readonly string[];
  thumbnailUrls?: readonly string[];
  title: string;
  privateMedia?: boolean;
}) {
  const photos = useMemo(
    () => urls.map((url) => mediaUrl(url)).filter((url): url is string => Boolean(url)),
    [urls],
  );
  const thumbnails = useMemo(
    () => (thumbnailUrls ?? []).map((url) => mediaUrl(url)),
    [thumbnailUrls],
  );
  const [index, setIndex] = useState(0);
  const [pageWidth, setPageWidth] = useState(360);
  const [highQuality, setHighQuality] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { dataSaver } = useImagePreferences();

  useEffect(() => {
    if (privateMedia || dataSaver || highQuality) return;
    const nextPhoto = photos[index + 1];
    if (!nextPhoto) return;
    const nextUrl = optimizedMediaUrl(nextPhoto, 1200);
    if (nextUrl) void Image.prefetch(nextUrl, { cachePolicy: 'disk' });
  }, [dataSaver, highQuality, index, photos, privateMedia]);

  if (photos.length === 0) {
    return (
      <View className="aspect-[4/3] w-full items-center justify-center gap-1 bg-surface-subtle">
        <Feather name="image" size={24} color={colors.muted} />
        <Text className="text-sm text-muted-foreground">No photographs yet</Text>
      </View>
    );
  }

  return (
    <View
      className="w-full gap-2"
      onLayout={(event) => {
        const width = event.nativeEvent.layout.width;
        if (width > 0 && width !== pageWidth) setPageWidth(width);
      }}
    >
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          const width = event.nativeEvent.layoutMeasurement.width;
          if (width <= 0) return;
          setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
          setHighQuality(false);
        }}
      >
        {photos.map((photo, position) => {
          const isNear = Math.abs(position - index) <= 1;
          const imageWidth = dataSaver ? 640 : 1200;
          const imageSource = privateMedia
            ? photo
            : highQuality && position === index
              ? (optimizedMediaUrl(photo, 1200) ?? photo)
              : (optimizedMediaUrl(photo, imageWidth) ?? photo);
          const thumbnail = thumbnails[position];

          return (
            <View
              key={`${position}:${photo}`}
              style={{ width: pageWidth, height: Math.round(pageWidth * 0.625) }}
              className="overflow-hidden bg-surface-subtle"
            >
              {isNear ? (
                <OptimizedImage
                  source={imageSource}
                  fallbackSource={photo}
                  placeholderSource={
                    !privateMedia && thumbnail && thumbnail !== photo
                      ? { uri: thumbnail }
                      : undefined
                  }
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                  cachePolicy={privateMedia ? 'none' : 'disk'}
                  privateMedia={privateMedia}
                  priority={position === 0 ? 'high' : 'normal'}
                  recyclingKey={`${position}:${photo}`}
                  accessibilityLabel={`${title}, photograph ${position + 1} of ${photos.length}`}
                />
              ) : null}
            </View>
          );
        })}
      </ScrollView>

      {photos.length > 1 ? (
        <View className="flex-row justify-center gap-1.5">
          {photos.map((photo, position) => (
            <Pressable
              key={`${position}:${photo}`}
              accessibilityRole="button"
              accessibilityLabel={`Show photograph ${position + 1}`}
              accessibilityState={{ selected: position === index }}
              onPress={() => {
                setIndex(position);
                setHighQuality(false);
                scrollRef.current?.scrollTo({ x: position * pageWidth, animated: true });
              }}
              className={
                position === index
                  ? 'h-1.5 w-4 rounded-full bg-primary'
                  : 'h-1.5 w-1.5 rounded-full bg-border'
              }
            />
          ))}
        </View>
      ) : null}

      {dataSaver ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            highQuality ? 'Use data-saving image quality' : 'Load higher-quality photo'
          }
          onPress={() => setHighQuality((current) => !current)}
          className="self-center rounded-full px-3 py-1"
        >
          <Text className="text-xs font-medium text-primary">
            {highQuality ? 'Use data-saving quality' : 'Load higher-quality photo'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
