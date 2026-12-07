import { Stack } from 'expo-router';

import { colors } from '@/lib/colors';

/**
 * The sign-in and sign-up screens.
 *
 * They are a group of their own because a person who is signing in has
 * somewhere to be when they are done, and a person who has just signed up
 * has somewhere to be too.
 */
export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-up" />
      <Stack.Screen name="forgot-password" />
    </Stack>
  );
}
