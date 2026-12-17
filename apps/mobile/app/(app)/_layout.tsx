import { Redirect, Stack } from 'expo-router';

import { Screen } from '@/components/ui/screen';
import { LoadingState } from '@/components/ui/state';
import { colors } from '@/lib/colors';
import { useSession } from '@/providers/session-provider';

/**
 * The account screens.
 *
 * They belong to an account, so the guard sits here rather than in each
 * screen: a person who is not signed in is sent to the sign-in screen, and
 * one who is signing in for the first time is not shown an empty account
 * while the session is still being read.
 */
export default function AccountLayout() {
  const { signedIn, restoring } = useSession();

  if (restoring) {
    return (
      <Screen>
        <LoadingState label="Checking your account…" />
      </Screen>
    );
  }

  if (!signedIn) {
    return <Redirect href="/sign-in" />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="viewings/index" />
      <Stack.Screen name="viewings/[id]" />
      <Stack.Screen name="viewings/book" />
      <Stack.Screen name="deals/index" options={{ title: 'My deals' }} />
      <Stack.Screen name="deals/[id]" options={{ title: 'Deal & final payment' }} />
      <Stack.Screen name="tenancy" />
      <Stack.Screen name="wallet" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="landlord-tenants" />
      <Stack.Screen name="guide" options={{ title: 'Quick guide' }} />
    </Stack>
  );
}
