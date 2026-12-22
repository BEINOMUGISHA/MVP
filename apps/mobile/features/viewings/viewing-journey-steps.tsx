import { Link } from 'expo-router';
import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { VIEWING_JOURNEY_STEPS } from '@webinfo-net/shared';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text, Caption } from '@/components/ui/text';

const STEP_ICONS = {
  search: 'search',
  calendar: 'calendar',
  wallet: 'credit-card',
  key: 'key',
} as const;

/** The same viewing journey as the web homepage, arranged for a phone. */
export function ViewingJourneySteps() {
  return (
    <View className="gap-3 px-4">
      <View className="gap-1">
        <Text className="font-display text-lg font-bold text-foreground">
          How viewing passes work
        </Text>
        <Caption>Four clear steps from finding a home to seeing it in person.</Caption>
      </View>

      <View className="flex-row flex-wrap gap-3">
        {VIEWING_JOURNEY_STEPS.map((step, index) => (
          <Card key={step.title} className="basis-[47%] flex-grow">
            <CardContent className="gap-3 p-4">
              <View className="flex-row items-center justify-between">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent">
                  <Feather
                    name={STEP_ICONS[step.icon]}
                    size={18}
                    color="#164634"
                  />
                </View>
                <Text className="font-display text-xl font-extrabold tabular-nums text-ink-200">
                  {String(index + 1).padStart(2, '0')}
                </Text>
              </View>
              <Text className="font-display text-sm font-bold text-foreground">{step.title}</Text>
              <Caption className="leading-5">{step.description}</Caption>
            </CardContent>
          </Card>
        ))}
      </View>

      <Link href="/passes" asChild>
        <Button variant="outline">
          <Feather name="arrow-right" size={15} color="#123b31" />
          <Text className="font-semibold text-foreground">See available viewing passes</Text>
        </Button>
      </Link>
    </View>
  );
}
