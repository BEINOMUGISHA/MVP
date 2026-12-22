import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import type { ImageProps } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors } from '@/lib/colors';
import { useImagePreferences } from '@/providers/image-preferences-provider';

type ImageSource = NonNullable<ImageProps['source']>;

export interface OptimizedImageProps extends Omit<ImageProps, 'source' | 'placeholder'> {
  className?: string;
  source: ImageSource;
  /** Direct source used if the image optimizer is unavailable. */
  fallbackSource?: ImageSource;
  /** A tiny real preview or hash rendered while the main source loads. */
  placeholderSource?: NonNullable<ImageProps['placeholder']>;
  /** Keep private/account media out of the persistent disk cache. */
  privateMedia?: boolean;
}

/** A shared Expo Image view with stable cache identity and a bounded retry. */
export function OptimizedImage({
  source,
  fallbackSource,
  placeholderSource,
  privateMedia = false,
  cachePolicy,
  transition,
  style,
  className,
  onError,
  onLoad,
  ...props
}: OptimizedImageProps) {
  const { loaded: imagePreferencesLoaded } = useImagePreferences();
  const [useFallback, setUseFallback] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const imageSource = useFallback && fallbackSource ? fallbackSource : source;

  if (!imagePreferencesLoaded) {
    return <View style={style} className={`bg-surface-subtle ${className ?? ''}`} />;
  }

  const handleError: ImageProps['onError'] = (event) => {
    onError?.(event);
    if (!useFallback && fallbackSource) {
      setUseFallback(true);
      return;
    }
    setFailed(true);
  };

  if (failed) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Image unavailable. Tap to retry."
        onPress={() => {
          setUseFallback(false);
          setFailed(false);
          setRetry((value) => value + 1);
        }}
        style={style}
        className={`items-center justify-center bg-surface-subtle ${className ?? ''}`}
      >
        <Feather name="image" size={18} color={colors.muted} />
        <Text className="mt-1 text-[10px] text-muted-foreground">Tap to retry</Text>
      </Pressable>
    );
  }

  const normalizedSource = withStableCacheKey(imageSource);
  const placeholder =
    typeof placeholderSource === 'string' ? { uri: placeholderSource } : placeholderSource;

  return (
    <View style={style} className={`overflow-hidden bg-surface-subtle ${className ?? ''}`}>
      <Image
        key={retry}
        {...props}
        source={normalizedSource}
        placeholder={placeholder}
        placeholderContentFit={props.contentFit ?? 'cover'}
        cachePolicy={privateMedia ? 'none' : (cachePolicy ?? 'disk')}
        transition={transition ?? { duration: 140, skipOnCacheHit: 'memory' }}
        onError={handleError}
        onLoad={(event) => {
          setFailed(false);
          onLoad?.(event);
        }}
        style={{ width: '100%', height: '100%' }}
      />
    </View>
  );
}

function withStableCacheKey(source: ImageSource): ImageSource {
  if (
    typeof source !== 'object' ||
    source === null ||
    Array.isArray(source) ||
    !('uri' in source)
  ) {
    return source;
  }

  const uri = source.uri;
  if (typeof uri !== 'string') return source;
  return { ...source, cacheKey: source.cacheKey ?? uri };
}
