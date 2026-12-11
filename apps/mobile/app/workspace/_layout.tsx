import { Redirect, Stack } from 'expo-router';

import { Screen } from '@/components/ui/screen';
import { LoadingState } from '@/components/ui/state';
import { mobileRouteFor } from '@/lib/auth';
import { colors } from '@/lib/colors';
import { useSession } from '@/providers/session-provider';

/**
 * The workspace.
 *
 * The screens here are the agency's own — its listings, its leads, its
 * tenants, its money — so they are kept apart from the public site and from
 * the customer's account.
 *
 * The guard sits here rather than in each screen, for the same reason the
 * customer's account screens carry one: a person who is not signed in is
 * sent to the sign-in screen, and a person who is signed in but does not work
 * for an agency is sent to the screen that is theirs. The backend refuses
 * the data either way — this is about showing somebody a sensible screen
 * rather than a broken one.
 */
export default function WorkspaceLayout() {
  const { signedIn, restoring, dashboard } = useSession();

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

  if (dashboard && dashboard.kind !== 'agency') {
    return <Redirect href={mobileRouteFor(dashboard)} />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
