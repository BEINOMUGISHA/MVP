import { AppState, View } from 'react-native';
import { Link, Redirect, Stack, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { LoadingState } from '@/components/ui/state';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { mobileRouteFor } from '@/lib/auth';
import { colors } from '@/lib/colors';
import { getAgencyId, getSubscriptionAccess } from '@/lib/workspace';
import { useSession } from '@/providers/session-provider';

const RESTRICTED_WORKSPACE_PATHS = [
  '/workspace/properties/new',
  '/workspace/team',
  '/workspace/automation',
  '/workspace/commission-rules',
  '/workspace/reports',
  '/workspace/settings',
];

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
  const { signedIn, restoring, dashboard, signOut } = useSession();
  const pathname = usePathname();
  const [resumeCount, setResumeCount] = useState(0);
  const entitlement = useAsync(async () => {
    if (dashboard?.kind !== 'agency') return null;
    return getSubscriptionAccess(await getAgencyId());
  }, [dashboard?.kind, pathname, resumeCount]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') setResumeCount((count) => count + 1);
    });
    return () => listener.remove();
  }, []);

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

  const subscriptionRestricted =
    RESTRICTED_WORKSPACE_PATHS.includes(pathname) ||
    (pathname.startsWith('/workspace/properties/') && pathname.endsWith('/edit'));
  if (subscriptionRestricted && entitlement.loading) {
    return (
      <Screen>
        <LoadingState label="Checking your agency subscription…" />
      </Screen>
    );
  }

  if (subscriptionRestricted && (!entitlement.data || !entitlement.data.canWrite)) {
    const verified = !entitlement.error && entitlement.data !== null;
    const reason = entitlement.data?.reason;
    return (
      <Screen>
        <View className="flex-1 justify-center p-5">
          <Card>
            <CardContent className="gap-4 p-5">
              <SectionTitle>
                {!verified
                  ? 'Subscription status unavailable'
                  : reason === 'trial-ended'
                    ? 'Your free trial has ended'
                    : 'Subscription required to continue'}
              </SectionTitle>
              <Caption>
                {!verified
                  ? 'We could not verify your agency entitlement. Try again or open billing to check the current status.'
                  : 'Subscription controlled business features are paused. Your existing records are preserved, and essential tenancy, safety and customer commitments remain available.'}
              </Caption>
              {verified && entitlement.data?.trialEndsAt ? (
                <Text className="text-sm text-muted-foreground">
                  Trial ended {new Date(entitlement.data.trialEndsAt).toLocaleDateString()}.
                </Text>
              ) : null}
              <Link href="/workspace/subscription" asChild>
                <Button>
                  <Text className="font-semibold text-primary-foreground">Open subscription and billing</Text>
                </Button>
              </Link>
              <Button variant="outline" onPress={() => void signOut()}>
                <Text className="font-semibold text-foreground">Sign out</Text>
              </Button>
            </CardContent>
          </Card>
        </View>
      </Screen>
    );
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
