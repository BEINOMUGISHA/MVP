import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text, Text as MutedText } from '@/components/ui/text';
import {
  acknowledgeMobileViewing,
  cancelMobileViewing,
  getMobileViewing,
  submitMobileFeedback,
  type MobileViewing,
} from '@/lib/viewings';

/**
 * One viewing, on the phone.
 *
 * The address is the point of this screen, and it is only here because the
 * server decided this customer is entitled to it. A viewing that has not been
 * confirmed yet shows the same screen with the address withheld and a plain
 * explanation of why.
 */
export default function ViewingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [viewing, setViewing] = useState<MobileViewing | null>(null);

  useEffect(() => {
    let cancelled = false;

    getMobileViewing(id ?? '').then((result) => {
      if (!cancelled) setViewing(result);
    });

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (!viewing) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={['top']}>
        <View className="flex-1 justify-center p-4">
          <MutedText className="text-sm">Loading the viewing…</MutedText>
        </View>
      </SafeAreaView>
    );
  }

  /**
   * Hand the route to the Google Maps app.
   *
   * The deep link opens turn-by-turn navigation where the phone supports it;
   * the web link is the fallback for a handset without the app.
   */
  async function openDirections() {
    if (!viewing) return;

    const destination = `${viewing.latitude ?? 0},${viewing.longitude ?? 0}`;
    const deepLink = `google.navigation:q=${destination}&mode=driving`;

    try {
      await Linking.openURL(deepLink);
    } catch {
      if (viewing.navigationUrl) {
        await Linking.openURL(viewing.navigationUrl);
      } else {
        Alert.alert('No map', 'There is no map link for this viewing yet.');
      }
    }
  }

  /** Acknowledge the appointment. */
  async function acknowledge() {
    try {
      await acknowledgeMobileViewing(viewing!.id);
      setViewing({ ...viewing!, status: 'confirmed' });
    } catch (error) {
      Alert.alert(
        'Not saved',
        error instanceof Error ? error.message : 'The appointment could not be acknowledged.',
      );
    }
  }

  /** Cancel the viewing. */
  function cancel() {
    Alert.alert('Cancel this viewing?', 'Your credit comes back to your wallet.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel the viewing',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelMobileViewing(viewing!.id, 'Cancelled from the app.');
            setViewing({ ...viewing!, status: 'cancelled' });
          } catch (error) {
            Alert.alert(
              'Not saved',
              error instanceof Error ? error.message : 'The viewing could not be cancelled.',
            );
          }
        },
      },
    ]);
  }

  /** Leave feedback. */
  function rate() {
    Alert.alert('How was the viewing?', 'Pick a rating.', [
      ...[5, 4, 3, 2, 1].map((value) => ({
        text: `${value} out of 5`,
        onPress: async () => {
          try {
            await submitMobileFeedback({ bookingId: viewing!.id, rating: value });
            Alert.alert('Thank you', 'Your feedback has been sent to the agent.');
          } catch (error) {
            Alert.alert(
              'Not sent',
              error instanceof Error ? error.message : 'The feedback could not be sent.',
            );
          }
        },
      })),
      { text: 'Not now', style: 'cancel' },
    ]);
  }

  const canAcknowledge = viewing.status === 'confirmed';
  const canCancel = ['requested', 'confirmed', 'rescheduled'].includes(viewing.status);
  const canRate = viewing.status === 'completed';

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <Text className="text-xl font-semibold text-foreground">{viewing.propertyTitle}</Text>
          <MutedText className="text-sm">
            {new Date(viewing.scheduledFor).toLocaleString('en-UG', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </MutedText>
          <MutedText className="text-xs uppercase tracking-wide text-muted-foreground">
            {viewing.status}
          </MutedText>
        </View>

        {/* The address */}
        <Card>
          <CardContent className="gap-2">
            <Text className="text-base font-semibold text-foreground">Where to go</Text>

            {viewing.isExact && viewing.address ? (
              <MutedText className="text-sm">{viewing.address}</MutedText>
            ) : (
              <MutedText className="text-sm">
                The exact address opens up once the agent has confirmed your appointment.
              </MutedText>
            )}

            {viewing.meetingPoint ? (
              <MutedText className="text-sm">
                Meet at {viewing.meetingPoint.label}
                {viewing.meetingPoint.instructions ? ` — ${viewing.meetingPoint.instructions}` : ''}
              </MutedText>
            ) : null}

            {viewing.isExact ? (
              <Button onPress={openDirections}>
                <Text className="font-medium text-primary-foreground">Open in Google Maps</Text>
              </Button>
            ) : null}
          </CardContent>
        </Card>

        {/* The agent */}
        {viewing.agentName ? (
          <Card>
            <CardContent className="gap-2">
              <Text className="text-base font-semibold text-foreground">Your agent</Text>
              <MutedText className="text-sm">{viewing.agentName}</MutedText>

              {viewing.agentPhone ? (
                <Button
                  variant="outline"
                  onPress={() => Linking.openURL(`tel:${viewing.agentPhone}`)}
                >
                  <Text className="font-medium text-foreground">Call the agent</Text>
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {/* The actions */}
        <View className="gap-2">
          {canAcknowledge ? (
            <Button onPress={acknowledge}>
              <Text className="font-medium text-primary-foreground">I will be there</Text>
            </Button>
          ) : null}

          {canRate ? (
            <Button variant="outline" onPress={rate}>
              <Text className="font-medium text-foreground">Leave feedback</Text>
            </Button>
          ) : null}

          {canCancel ? (
            <Button variant="destructive" onPress={cancel}>
              <Text className="font-medium text-primary-foreground">Cancel the viewing</Text>
            </Button>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
