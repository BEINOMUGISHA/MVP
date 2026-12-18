import { Link } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text, Text as MutedText } from '@/components/ui/text';
import { getMobileViewings, type MobileViewing } from '@/lib/viewings';

/**
 * The customer's viewings on the phone.
 *
 * The screen is split into what is coming and what has been, because on a
 * phone those are two different questions, and the one that matters on the
 * day is the first.
 */
export default function ViewingsScreen() {
  const [upcoming, setUpcoming] = useState<MobileViewing[]>([]);
  const [past, setPast] = useState<MobileViewing[]>([]);
  const [loading, setLoading] = useState(true);

  /**
   * Load the viewings whenever the screen comes back into focus.
   *
   * The split into what is coming and what has been is made here rather than
   * during the render, so that the clock is read once per load.
   */
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      getMobileViewings()
        .then((result) => {
          if (cancelled) return;

          const now = Date.now();
          setUpcoming(result.filter((viewing) => viewing.scheduledFor >= now));
          setPast(result.filter((viewing) => viewing.scheduledFor < now));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });

      return () => {
        cancelled = true;
      };
    }, []),
  );

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="gap-6 p-4 pb-10">
        <View className="gap-1">
          <Text className="font-display text-[30px] leading-9 font-extrabold tracking-tight text-foreground">
            My viewings
          </Text>
          <MutedText className="text-sm">
            Where you are going, when, and who you are meeting.
          </MutedText>
        </View>

        <Link href="/book-viewing" asChild>
          <Button>
            <Text className="font-medium text-primary-foreground">Book a viewing</Text>
          </Button>
        </Link>

        {loading ? <MutedText className="text-sm">Loading your viewings…</MutedText> : null}

        {upcoming.length > 0 ? (
          <View className="gap-3">
            <Text className="text-lg font-semibold text-foreground">Coming up</Text>

            {upcoming.map((viewing) => (
              <Link key={viewing.id} href={`/viewings/${viewing.id}`} asChild>
                <Card>
                  <CardContent className="gap-1">
                    <Text className="text-base font-semibold text-foreground">
                      {viewing.propertyTitle}
                    </Text>
                    <MutedText className="text-sm">
                      {new Date(viewing.scheduledFor).toLocaleString('en-UG', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </MutedText>
                    <MutedText className="text-xs uppercase tracking-wide text-muted-foreground">
                      {viewing.status}
                    </MutedText>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </View>
        ) : null}

        {past.length > 0 ? (
          <View className="gap-3">
            <Text className="text-lg font-semibold text-foreground">Your history</Text>

            {past.map((viewing) => (
              <Link key={viewing.id} href={`/viewings/${viewing.id}`} asChild>
                <Card>
                  <CardContent className="gap-1">
                    <Text className="text-base font-semibold text-foreground">
                      {viewing.propertyTitle}
                    </Text>
                    <MutedText className="text-sm">
                      {new Date(viewing.scheduledFor).toLocaleDateString('en-UG', {
                        dateStyle: 'medium',
                      })}
                    </MutedText>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </View>
        ) : null}

        {!loading && upcoming.length === 0 && past.length === 0 ? (
          <Card>
            <CardContent className="gap-2">
              <Text className="text-base font-semibold text-foreground">No viewings yet</Text>
              <MutedText className="text-sm">
                Buy a viewing pass, then pick the properties you want to see and choose a time.
              </MutedText>
            </CardContent>
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
