import { Feather } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import * as React from 'react';
import type { ColorValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion';
import { colors } from '@/lib/colors';
import { useLocale } from '@/providers/locale-provider';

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

export default function TabLayout() {
  const { t } = useLocale();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.line,
          borderTopWidth: 1,
          elevation: 0,
          minHeight: 60,
          paddingTop: 5,
          paddingBottom: 5,
        },
        tabBarLabelStyle: { fontFamily: 'Inter', fontSize: 11, fontWeight: '600' },
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('home'),
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon name="home" color={color} size={size} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: t('explore'),
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon name="compass" color={color} size={size} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: t('saved'),
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon name="heart" color={color} size={size} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('profile'),
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon name="user" color={color} size={size} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}
