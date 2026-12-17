import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Link } from 'expo-router';

import { MobileInAppPayment } from '@/components/payments/in-app-payment';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { getPassCatalogue } from '@/lib/catalogue';
import { formatCurrency } from '@/lib/format';

/**
 * The viewing passes.
 *
 * A pass is a bundle of viewings an agency sells, so the phone shows the
 * same packages the website sells, read from the same place.
 */
export default function PassesScreen() {
  const packages = useAsync(() => getPassCatalogue(), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (packages.loading) {
    return (
      <Screen>
        <LoadingState label="Loading the passes…" />
      </Screen>
    );
  }

  if (packages.error) {
    return (
      <Screen>
        <ErrorState message={packages.error} onRetry={packages.reload} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <SectionTitle>Viewing passes</SectionTitle>
          <Caption>
            A pass buys you a number of viewings at the agencies taking part, for a set period.
          </Caption>
        </View>

        <Link href="/viewing-pass" asChild>
          <Button variant="outline">
            <Text className="font-medium text-foreground">Already booked? View your pass</Text>
          </Button>
        </Link>

        {packages.data && packages.data.length > 0 ? (
          packages.data.map((item) => (
            <Card key={item.id}>
              <CardContent className="gap-2">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-base font-semibold text-foreground">
                    {item.name}
                  </Text>
                  {item.promoLabel ? <Badge tone="warning">{item.promoLabel}</Badge> : null}
                </View>
                {item.description ? (
                  <Text className="text-sm text-muted-foreground">{item.description}</Text>
                ) : null}
                <CardRow>
                  <Caption>Price</Caption>
                  <Text className="text-sm font-semibold text-primary">
                    {formatCurrency(item.price)}
                  </Text>
                </CardRow>
                <CardRow>
                  <Caption>Viewings included</Caption>
                  <Text className="text-sm text-foreground">{item.credits}</Text>
                </CardRow>
                <CardRow>
                  <Caption>Valid for</Caption>
                  <Text className="text-sm text-foreground">{item.validityDays} days</Text>
                </CardRow>
                <Button
                  className="mt-2"
                  onPress={() => setSelectedId(selectedId === item.id ? null : item.id)}
                >
                  <Text className="font-medium text-primary-foreground">
                    {selectedId === item.id ? 'Hide checkout' : 'Buy pass'}
                  </Text>
                </Button>

                {selectedId === item.id ? (
                  <View className="mt-2">
                    <MobileInAppPayment
                      purpose="viewing-pass"
                      relatedId={item.id}
                      currency={item.currency}
                      allowedMethods={['mobile-money']}
                      narration={item.name}
                      label={`Pay ${formatCurrency(item.price)}`}
                    />
                  </View>
                ) : null}

                <Link href="/wallet" asChild>
                  <Button variant="outline">
                    <Text className="font-medium text-foreground">See my wallet</Text>
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))
        ) : (
          <EmptyState
            title="No passes are on sale right now"
            description="Agencies publish their own passes, and they come and go."
          />
        )}
      </ScrollView>
    </Screen>
  );
}
