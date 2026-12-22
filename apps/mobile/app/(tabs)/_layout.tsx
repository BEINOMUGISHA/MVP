import Feather from '@expo/vector-icons/Feather';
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
    <Animated.View
      style={animatedStyle}
      className={
        focused
          ? 'h-8 w-12 items-center justify-center rounded-full bg-emerald-50'
          : 'h-8 w-12 items-center justify-center rounded-full'
      }
    >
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
          borderTopColor: 'transparent',
          borderTopWidth: 0,
          elevation: 8,
          height: 68,
          paddingTop: 7,
          paddingBottom: 6,
          shadowColor: colors.brand,
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.08,
          shadowRadius: 14,
        },
        tabBarItemStyle: { gap: 1 },
        tabBarLabelStyle: { fontFamily: 'Inter', fontSize: 10, fontWeight: '600' },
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
