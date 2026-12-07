import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text as MutedText } from '@/components/ui/text';
import {
  bookMobileViewings,
  getMobileBookableProperties,
  getMobileSlots,
  type MobileProperty,
  type MobileSlot,
} from '@/lib/viewings';

/**
 * Booking a viewing on the phone.
 *
 * The same four steps as the web: the properties, the date, the slot, and
 * the confirmation. The slot list comes from the backend, so a time that
 * somebody else has taken is never offered.
 */

/** How many days ahead a customer may book. */
const HORIZON_DAYS = 21;

export default function BookViewingScreen() {
  const router = useRouter();

  const [properties, setProperties] = useState<MobileProperty[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<MobileSlot[]>([]);
  const [slot, setSlot] = useState<MobileSlot | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getMobileBookableProperties().then(setProperties);
  }, []);

  /** The next three weeks, as local dates. */
  const dates = useMemo(() => {
    const today = new Date();
    const days: { key: string; label: string }[] = [];

    for (let offset = 1; offset <= HORIZON_DAYS; offset += 1) {
      const day = new Date(today);
      day.setDate(today.getDate() + offset);

      days.push({
        key: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(
          day.getDate(),
        ).padStart(2, '0')}`,
        label: new Intl.DateTimeFormat('en-UG', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        }).format(day),
      });
    }

    return days;
  }, []);

  /** Load the slots for the chosen date. */
  useEffect(() => {
    if (!date || selected.length === 0) return;

    let cancelled = false;

    getMobileSlots(selected[0]!, date).then((result) => {
      if (!cancelled) {
        setSlots(result);
        setSlot(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [date, selected]);

  /** Add or remove a listing from the selection. */
  function toggle(propertyId: string) {
    setSelected((current) =>
      current.includes(propertyId)
        ? current.filter((id) => id !== propertyId)
        : [...current, propertyId],
    );
  }

  /** Send the booking. */
  async function submit() {
    if (!slot || !date) return;

    setBusy(true);

    try {
      const result = await bookMobileViewings({
        propertyIds: selected,
        entitlementId: 'wallet',
        scheduledFor: slot.start,
        slotEnd: slot.end,
        slot: 'morning',
      });

      if (!result.ok) {
        Alert.alert('Not booked', result.error ?? 'The viewing could not be booked.');
        return;
      }

      router.back();
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="gap-6 p-4 pb-10">
        <View className="gap-1">
          <Text className="text-2xl font-bold text-foreground">Book a viewing</Text>
          <MutedText className="text-sm">
            Pick the properties, then the day, then the time.
          </MutedText>
        </View>

        {/* The properties */}
        <View className="gap-3">
          <Text className="text-lg font-semibold text-foreground">Which properties?</Text>

          {properties.map((property) => {
            const isSelected = selected.includes(property.id);

            return (
              <Pressable
                key={property.id}
                onPress={() => toggle(property.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
              >
                <Card className={isSelected ? 'border-primary' : undefined}>
                  <CardContent className="gap-1">
                    <Text className="text-base font-semibold text-foreground">
                      {property.title}
                    </Text>
                    {property.district ? (
                      <MutedText className="text-sm">{property.district}</MutedText>
                    ) : null}
                    <MutedText className="text-xs uppercase tracking-wide text-muted-foreground">
                      {isSelected ? 'Selected' : 'Not selected'}
                    </MutedText>
                  </CardContent>
                </Card>
              </Pressable>
            );
          })}
        </View>

        {/* The date */}
        {selected.length > 0 ? (
          <View className="gap-3">
            <Text className="text-lg font-semibold text-foreground">Which day?</Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2">
                {dates.map((entry) => (
                  <Pressable
                    key={entry.key}
                    onPress={() => setDate(entry.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: date === entry.key }}
                  >
                    <Card className={date === entry.key ? 'border-primary' : undefined}>
                      <CardContent>
                        <Text className="text-sm font-semibold text-foreground">{entry.label}</Text>
                      </CardContent>
                    </Card>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>
        ) : null}

        {/* The slot */}
        {date ? (
          <View className="gap-3">
            <Text className="text-lg font-semibold text-foreground">What time?</Text>

            {slots.length === 0 ? (
              <MutedText className="text-sm">There are no slots on that day.</MutedText>
            ) : (
              <View className="gap-2">
                {slots.map((entry) => (
                  <Pressable
                    key={entry.id}
                    disabled={!entry.available}
                    onPress={() => setSlot(entry)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: slot?.start === entry.start }}
                  >
                    <Card className={slot?.start === entry.start ? 'border-primary' : undefined}>
                      <CardContent>
                        <Text
                          className={
                            entry.available
                              ? 'text-sm font-semibold text-foreground'
                              : 'text-sm font-semibold text-muted-foreground line-through'
                          }
                        >
                          {entry.label}
                        </Text>
                      </CardContent>
                    </Card>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {slot ? (
          <Button onPress={submit} disabled={busy}>
            <Text className="font-medium text-primary-foreground">
              {busy ? 'Requesting…' : 'Request the viewing'}
            </Text>
          </Button>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
