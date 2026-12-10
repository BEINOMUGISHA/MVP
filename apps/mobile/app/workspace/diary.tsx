import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Text, Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatDateTime } from '@/lib/format';
import { getWorkspace } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAsync } from '@/hooks/use-async';

/**
 * The agent's diary.
 *
 * The viewings they have, in the order they happen — the screen that answers
 * "who am I seeing, and when".
 */
export default function WorkspaceDiaryScreen() {
  const [scope, setScope] = useState<'upcoming' | 'past'>('upcoming');

  const workspace = useAsync(() => getWorkspace(), []);

  const viewings = workspace.data?.viewings ?? [];
  const now = workspace.data?.fetchedAt ?? 0;
  const shown = viewings.filter((viewing) =>
    scope === 'upcoming' ? viewing.scheduledFor >= now : viewing.scheduledFor < now,
  );

  return (
    <WorkspaceScreen title="Diary" subtitle="Your viewings, in order.">
      <View className="flex-row gap-2">
        {(['upcoming', 'past'] as const).map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: scope === value }}
            onPress={() => setScope(value)}
            className={
              scope === value
                ? 'rounded-full bg-primary px-3 py-1.5'
                : 'rounded-full border border-input bg-background px-3 py-1.5'
            }
          >
            <Text
              className={
                scope === value
                  ? 'text-xs font-medium capitalize text-primary-foreground'
                  : 'text-xs font-medium capitalize text-foreground'
              }
            >
              {value}
            </Text>
          </Pressable>
        ))}
      </View>

      {workspace.loading ? <LoadingState label="Loading your diary…" /> : null}
      {workspace.error ? <ErrorState message={workspace.error} onRetry={workspace.reload} /> : null}

      {shown.length > 0 ? (
        <View className="gap-2">
          {shown.map((viewing) => (
            <Card key={viewing.id}>
              <CardContent className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-sm font-semibold text-foreground">
                    {viewing.propertyTitle}
                  </Text>
                  <Badge
                    tone={
                      viewing.status === 'completed'
                        ? 'success'
                        : viewing.status === 'cancelled'
                          ? 'danger'
                          : 'neutral'
                    }
                  >
                    {viewing.status}
                  </Badge>
                </View>
                {viewing.guestName ? <Caption>{viewing.guestName}</Caption> : null}
                {viewing.guestPhone ? <Caption>{viewing.guestPhone}</Caption> : null}
                <Caption>{formatDateTime(viewing.scheduledFor)}</Caption>
                {viewing.slot ? <Caption>{viewing.slot}</Caption> : null}
                {viewing.notes ? (
                  <Text className="text-sm text-muted-foreground">{viewing.notes}</Text>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {workspace.data && shown.length === 0 ? (
        <EmptyState
          title={scope === 'upcoming' ? 'No viewings booked' : 'Nothing in the past'}
          description={
            scope === 'upcoming'
              ? 'When a customer books a viewing of one of your listings, it appears here.'
              : 'Your past viewings will be listed here.'
          }
        />
      ) : null}
    </WorkspaceScreen>
  );
}
