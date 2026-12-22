import { Redirect, Stack } from 'expo-router';

import { Screen } from '@/components/ui/screen';
import { LoadingState } from '@/components/ui/state';
import { mobileRouteFor } from '@/lib/auth';
import { colors } from '@/lib/colors';
import { useSession } from '@/providers/session-provider';

const PLATFORM_STAFF_ROLES = ['platform-super-admin', 'platform-support-admin', 'platform-admin'];

/** Keep the platform console inside the session the backend assigned to it. */
export default function AdminLayout() {
  const { user, dashboard, signedIn, restoring } = useSession();

  if (restoring) {
    return (
      <Screen>
        <LoadingState label="Checking platform access…" />
      </Screen>
    );
  }

  if (!signedIn) return <Redirect href="/sign-in" />;

  if (!PLATFORM_STAFF_ROLES.includes(user?.role ?? '') || dashboard?.kind !== 'platform') {
    return <Redirect href={mobileRouteFor(dashboard)} />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="payments" />
      <Stack.Screen name="payment-ledger" />
      <Stack.Screen name="[section]" />
    </Stack>
  );
}
