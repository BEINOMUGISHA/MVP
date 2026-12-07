import { ScrollView, Text, View } from 'react-native';
import { Link } from 'expo-router';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { formatCurrency } from '@/lib/format';
import { convexQuery } from '@/lib/session';

/**
 * The plans an agency can be on.
 *
 * The plans are read from the backend rather than written here, so the phone
 * shows the plans that are actually on sale — the same ones the website
 * shows.
 */
interface PublicPlan {
  id: string;
  code: string;
  name: string;
  description?: string;
  price: number;
  currency: string;
  billingPeriod?: string;
  features?: string[];
  isActive: boolean;
  isPopular?: boolean;
}

export default function PricingScreen() {
  const plans = useAsync(() => convexQuery<PublicPlan[]>('plans:listPlans'), []);

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <SectionTitle>Plans for agencies</SectionTitle>
          <Caption>
            Every agency publishes under its own name, with its own commission rate. The plan sets
            what the agency gets from the platform.
          </Caption>
        </View>

        {plans.loading ? <Caption>Loading the plans…</Caption> : null}
        {plans.error ? <Caption className="text-destructive">{plans.error}</Caption> : null}

        {plans.data?.map((plan) => (
          <Card key={plan.id}>
            <CardContent className="gap-2">
              <View className="flex-row items-center gap-2">
                <Text className="flex-1 text-base font-semibold text-foreground">{plan.name}</Text>
                {plan.isPopular ? <Badge tone="warning">Most chosen</Badge> : null}
              </View>
              {plan.description ? (
                <Text className="text-sm text-muted-foreground">{plan.description}</Text>
              ) : null}
              <CardRow>
                <Caption>Price</Caption>
                <Text className="text-sm font-semibold text-primary">
                  {formatCurrency(plan.price)}
                  {plan.billingPeriod ? ` / ${plan.billingPeriod}` : ''}
                </Text>
              </CardRow>
              {plan.features?.length ? (
                <View className="gap-1">
                  {plan.features.map((feature) => (
                    <Caption key={feature}>· {feature}</Caption>
                  ))}
                </View>
              ) : null}
            </CardContent>
          </Card>
        ))}

        <Link href="/contact" asChild>
          <Text className="text-sm font-medium text-primary">Talk to us about a plan</Text>
        </Link>
      </ScrollView>
    </Screen>
  );
}
