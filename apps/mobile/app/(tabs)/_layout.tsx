import { Feather } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import * as React from 'react';
import type { ColorValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { colors } from '@/lib/colors';

/**
 * A tab icon.
 *
 * The active tab grows a little and lifts a hair, so the eye is told where
 * it is without having to read the label. The movement is small on purpose:
 * a tab bar that bounces reads as a toy.
 */
function TabIcon({
  name,
  color,
  size,
  focused,
}: {
  name: React.ComponentProps<typeof Feather>['name'];
  color: ColorValue;
  size: number;
  focused: boolean;
}) {
  const reduced = usePrefersReducedMotion();
  const scale = useSharedValue(focused ? 1 : 0.9);

  React.useEffect(() => {
    if (reduced) {
      scale.value = focused ? 1 : 0.9;
      return;
    }
    scale.value = withSpring(focused ? 1 : 0.9, { damping: 14, stiffness: 220 });
  }, [focused, reduced, scale]);

  const animatedStyle = useAnimatedStyle(
    () => ({
      transform: [{ translateY: focused ? -1 : 0 }, { scale: scale.value }],
    }),
    [focused],
  );

  return (
    <Animated.View style={animatedStyle}>
      <Feather
        name={name}
        color={typeof color === 'string' ? color : colors.mutedForeground}
        size={size}
      />
    </Animated.View>
  );
}

/**
 * The bottom tab bar.
 *
 * Four doors into the product: the home screen, the search, the saved
 * properties and the account. The active tab is the brand emerald rather
 * than a colour borrowed from somewhere else.
 */
export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.mutedForeground,
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon name="home" color={color} size={size} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Explore',
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon name="compass" color={color} size={size} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: 'Saved',
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon name="heart" color={color} size={size} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon name="user" color={color} size={size} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}
