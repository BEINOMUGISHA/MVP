import { ScrollView, View } from 'react-native';
import { Link } from 'expo-router';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { CountUp } from '@/components/motion';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { getWallet } from '@/lib/catalogue';
import { formatDate } from '@/lib/format';
import { useSession } from '@/providers/session-provider';

/**
 * The customer's wallet.
 *
 * The passes in it belong to an account, so the screen says what is needed
 * when there is no account rather than showing an empty list.
 */
export default function WalletScreen() {
  const { signedIn, restoring } = useSession();

  const wallet = useAsync(async () => {
    if (!signedIn) return null;

    return getWallet();
  }, [signedIn]);

  if (restoring || wallet.loading) {
    return (
      <Screen>
        <LoadingState label="Loading your wallet…" />
      </Screen>
    );
  }

  if (wallet.error) {
    return (
      <Screen>
        <ErrorState message={wallet.error} onRetry={wallet.reload} />
      </Screen>
    );
  }

  if (!signedIn) {
    return (
      <Screen>
        <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4">
          <SectionTitle>Your wallet</SectionTitle>
          <Card>
            <CardContent className="gap-3">
              <Caption>
                The passes you buy belong to your account, so they are there on every device you
                sign in on.
              </Caption>
              <Link href="/sign-in" asChild>
                <Button>
                  <Text className="font-medium text-primary-foreground">Sign in</Text>
                </Button>
              </Link>
            </CardContent>
          </Card>
          <Link href="/passes" asChild>
            <Text className="text-sm font-medium text-primary">See the passes on sale</Text>
          </Link>
        </ScrollView>
      </Screen>
    );
  }

  const passes = wallet.data ?? [];

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <SectionTitle>Your wallet</SectionTitle>
          <Caption>The viewing passes you hold and what is left on each of them.</Caption>
        </View>

        {passes.length > 0 ? (
          passes.map((pass) => (
            <Card key={pass.id}>
              <CardContent className="gap-2">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-base font-semibold text-foreground">
                    {pass.packageName}
                  </Text>
                  <Badge tone={pass.effectiveStatus === 'active' ? 'success' : 'neutral'}>
                    {pass.effectiveStatus}
                  </Badge>
                </View>
                <CardRow>
                  <Caption>Viewings left</Caption>
                  <CountUp value={pass.creditsAvailable} className="text-sm text-foreground" />
                </CardRow>
                <CardRow>
                  <Caption>Reserved</Caption>
                  <CountUp value={pass.creditsReserved} className="text-sm text-foreground" />
                </CardRow>
                <CardRow>
                  <Caption>Used</Caption>
                  <CountUp value={pass.creditsConsumed} className="text-sm text-foreground" />
                </CardRow>
                <CardRow>
                  <Caption>Expires</Caption>
                  <Text className="text-sm text-foreground">{formatDate(pass.expiresAt)}</Text>
                </CardRow>
                <Caption>{pass.daysRemaining} days remaining</Caption>
              </CardContent>
            </Card>
          ))
        ) : (
          <EmptyState
            title="You have no passes yet"
            description="A pass buys you a number of viewings at the agencies taking part."
            action={{ label: 'See the passes on sale', onPress: () => undefined }}
          />
        )}
      </ScrollView>
    </Screen>
  );
}
