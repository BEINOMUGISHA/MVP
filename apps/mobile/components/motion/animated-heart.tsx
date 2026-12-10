'use client';

import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as React from 'react';
import { Pressable } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';

/**
 * The favourite button.
 *
 * The heart gives a small bounce when the property is saved, so saving
 * something feels like something happened rather than something changed.
 *
 * Without a press handler it is just the icon, which is how it is used
 * inside a button that already does the pressing.
 */
export function AnimatedHeart({
  favourite,
  onPress,
  size = 20,
  color = '#64748b',
  favouriteColor = '#dc2626',
  label,
}: {
  favourite: boolean;
  onPress?: () => void;
  size?: number;
  /** The colour of the heart when the property is not saved. */
  color?: string;
  /** The colour of the heart when the property is saved. */
  favouriteColor?: string;
  label?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const scale = useSharedValue(favourite ? 1 : 0.86);

  React.useEffect(() => {
    if (reduced) {
      scale.value = favourite ? 1 : 0.86;
      return;
    }
    scale.value = withSpring(favourite ? 1 : 0.86, { damping: 12, stiffness: 260 });
  }, [favourite, reduced, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const icon = (
    <Animated.View style={animatedStyle}>
      <MaterialCommunityIcons
        name={favourite ? 'heart' : 'heart-outline'}
        size={size}
        color={favourite ? favouriteColor : color}
      />
    </Animated.View>
  );

  if (!onPress) {
    return icon;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: favourite }}
      accessibilityLabel={label ?? (favourite ? 'Remove from saved' : 'Save this property')}
      hitSlop={8}
    >
      {icon}
    </Pressable>
  );
}
