import { useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatDateTime } from '@/lib/format';
import { getAgentSchedule } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAsync } from '@/hooks/use-async';

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Agent schedule with available slots, appointments and follow-up tasks. */
export default function WorkspaceDiaryScreen() {
  const [day, setDay] = useState(() => new Date());
  const key = dateKey(day);
  const schedule = useAsync(() => getAgentSchedule(key), [key]);

  const moveDay = (days: number) => {
    setDay((current) => {
      const next = new Date(current);
      next.setDate(next.getDate() + days);
      return next;
    });
  };

  return (
    <WorkspaceScreen title="Viewings" subtitle="Your schedule, open slots and follow-ups.">
      <View className="flex-row items-center justify-between gap-2">
        <Button size="sm" variant="outline" onPress={() => moveDay(-1)}>
          <Text className="text-xs font-semibold text-foreground">Previous day</Text>
        </Button>
        <Text className="flex-1 text-center text-sm font-semibold text-foreground">
          {day.toLocaleDateString('en-UG', { weekday: 'short', day: 'numeric', month: 'short' })}
        </Text>
        <Button size="sm" variant="outline" onPress={() => moveDay(1)}>
          <Text className="text-xs font-semibold text-foreground">Next day</Text>
        </Button>
      </View>

      {schedule.loading ? <LoadingState label="Loading your schedule…" /> : null}
      {schedule.error ? <ErrorState message={schedule.error} onRetry={schedule.reload} /> : null}

      {schedule.data ? (
        <>
          <Card>
            <CardContent className="gap-2">
              <SectionTitle>Working slots</SectionTitle>
              {schedule.data.slots.length ? (
                <View className="flex-row flex-wrap gap-2">
                  {schedule.data.slots.map((slot) => (
                    <View
                      key={slot.start}
                      className={
                        slot.taken
                          ? 'rounded-xl border border-primary/20 bg-accent px-3 py-2'
                          : 'rounded-xl border border-border bg-card px-3 py-2'
                      }
                    >
                      <Text
                        className={
                          slot.taken
                            ? 'text-xs font-semibold text-primary'
                            : 'text-xs font-medium text-muted-foreground'
                        }
                      >
                        {slot.label}
                      </Text>
                      {slot.taken ? <Caption className="text-[10px]">Booked</Caption> : null}
                    </View>
                  ))}
                </View>
              ) : (
                <Caption>No availability is set for this day.</Caption>
              )}
            </CardContent>
          </Card>

          <View className="gap-2">
            <SectionTitle>Assigned viewings · {schedule.data.viewings.length}</SectionTitle>
            {schedule.data.viewings.length ? (
              schedule.data.viewings.map((viewing) => (
                <Link
                  key={viewing.id}
                  href={{ pathname: '/workspace/viewings/[id]', params: { id: viewing.id } }}
                  asChild
                >
                  <Pressable accessibilityRole="button">
                    <Card>
                      <CardContent className="gap-1">
                        <View className="flex-row items-center gap-2">
                          <Text className="flex-1 text-sm font-semibold text-foreground">
                            {viewing.property?.title ?? 'Property viewing'}
                          </Text>
                          <Badge
                            tone={
                              viewing.status === 'completed'
                                ? 'success'
                                : viewing.status === 'cancelled' || viewing.status === 'no-show'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {viewing.status}
                          </Badge>
                        </View>
                        <Caption>
                          {viewing.guestName ?? 'Customer'} · {formatDateTime(viewing.scheduledFor)}
                        </Caption>
                        <Caption>{viewing.slot}</Caption>
                      </CardContent>
                    </Card>
                  </Pressable>
                </Link>
              ))
            ) : (
              <EmptyState
                title="No viewings assigned"
                description="Appointments booked with your agency will show here."
              />
            )}
          </View>

          {schedule.data.followUps.length ? (
            <View className="gap-2">
              <SectionTitle>Follow-ups</SectionTitle>
              {schedule.data.followUps.map((followUp) => (
                <Card key={followUp.id}>
                  <CardContent className="gap-1">
                    <Text className="text-sm font-medium text-foreground">{followUp.note}</Text>
                    {followUp.dueAt ? (
                      <Caption>Due {formatDateTime(followUp.dueAt)}</Caption>
                    ) : (
                      <Caption>Open follow-up</Caption>
                    )}
                  </CardContent>
                </Card>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </WorkspaceScreen>
  );
}
