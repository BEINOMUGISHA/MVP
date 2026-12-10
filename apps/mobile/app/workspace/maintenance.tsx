import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Text, Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatRelativeTime } from '@/lib/format';
import { listMaintenanceRequests, updateMaintenanceRequest } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

const FILTERS: Array<{ value: string; label: string }> = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
];

/**
 * The maintenance requests.
 *
 * A request is the tenant telling you something is wrong, so the screen is
 * mostly a list with a way of moving each one on.
 */
export default function WorkspaceMaintenanceScreen() {
  const [status, setStatus] = useState('');

  const requests = useAgencyData((agencyId) =>
    listMaintenanceRequests(agencyId, status || undefined),
  );

  const move = async (requestId: string, next: string) => {
    await updateMaintenanceRequest(requestId, { status: next }).catch(() => undefined);
    requests.reload();
  };

  return (
    <WorkspaceScreen title="Maintenance" subtitle="What the tenants have reported.">
      <View className="flex-row flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <Pressable
            key={filter.value || 'all'}
            accessibilityRole="button"
            accessibilityState={{ selected: status === filter.value }}
            onPress={() => setStatus(filter.value)}
            className={
              status === filter.value
                ? 'rounded-full bg-primary px-3 py-1.5'
                : 'rounded-full border border-input bg-background px-3 py-1.5'
            }
          >
            <Text
              className={
                status === filter.value
                  ? 'text-xs font-medium text-primary-foreground'
                  : 'text-xs font-medium text-foreground'
              }
            >
              {filter.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {requests.loading ? <LoadingState label="Loading the requests…" /> : null}
      {requests.error ? <ErrorState message={requests.error} onRetry={requests.reload} /> : null}

      {requests.data && requests.data.length > 0 ? (
        <View className="gap-2">
          {requests.data.map((request) => (
            <Card key={request.id}>
              <CardContent className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-sm font-semibold text-foreground">
                    {request.title}
                  </Text>
                  <Badge
                    tone={
                      request.priority === 'urgent'
                        ? 'danger'
                        : request.status === 'completed'
                          ? 'success'
                          : 'neutral'
                    }
                  >
                    {request.priority ?? request.status}
                  </Badge>
                </View>
                {request.propertyTitle ? <Caption>{request.propertyTitle}</Caption> : null}
                {request.tenantName ? <Caption>{request.tenantName}</Caption> : null}
                {request.description ? (
                  <Text className="text-sm text-muted-foreground">{request.description}</Text>
                ) : null}
                <Caption>
                  Reported {formatRelativeTime(request.createdAt)}
                  {request.estimatedCost
                    ? ` · estimated ${formatCurrency(request.estimatedCost)}`
                    : ''}
                </Caption>

                {request.status !== 'completed' ? (
                  <View className="flex-row gap-2 pt-1">
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => move(request.id, 'in-progress')}
                      className="rounded-full border border-input px-3 py-1"
                    >
                      <Text className="text-xs font-medium text-foreground">Start</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => move(request.id, 'completed')}
                      className="rounded-full border border-input px-3 py-1"
                    >
                      <Text className="text-xs font-medium text-foreground">Mark done</Text>
                    </Pressable>
                  </View>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {requests.data && requests.data.length === 0 ? (
        <EmptyState title="Nothing to fix" description="There are no maintenance requests here." />
      ) : null}
    </WorkspaceScreen>
  );
}
