import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { formatDateTime } from '@/lib/format';
import {
  addAgentViewingFollowUp,
  confirmAgentViewing,
  getMobileViewing,
  recordAgentViewingAttendance,
  startAgentViewing,
} from '@/lib/viewings';
import { useAsync } from '@/hooks/use-async';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';

/** A staff detail view with the same confirmation and attendance actions as web. */
export default function WorkspaceViewingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const viewing = useAsync(() => getMobileViewing(id ?? ''), [id]);
  const [busy, setBusy] = useState(false);
  const [followUp, setFollowUp] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const runAction = async (work: () => Promise<void>, success: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await work();
      setNotice(success);
      viewing.reload();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'That change could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  if (viewing.loading) {
    return (
      <WorkspaceScreen title="Viewing">
        <LoadingState label="Loading appointment…" />
      </WorkspaceScreen>
    );
  }
  if (viewing.error) {
    return (
      <WorkspaceScreen title="Viewing">
        <ErrorState message={viewing.error} onRetry={viewing.reload} />
      </WorkspaceScreen>
    );
  }
  if (!viewing.data) {
    return (
      <WorkspaceScreen title="Viewing">
        <ErrorState message="This appointment could not be found." onRetry={() => router.back()} />
      </WorkspaceScreen>
    );
  }

  const item = viewing.data;
  const awaitingPayment = item.paymentState === 'unpaid';

  return (
    <WorkspaceScreen
      title={item.propertyTitle}
      subtitle={`${formatDateTime(item.scheduledFor)} · ${item.slot}`}
    >
      {notice ? (
        <Card className="border-primary/20 bg-accent">
          <CardContent>
            <Caption>{notice}</Caption>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="gap-2">
          <View className="flex-row items-center justify-between gap-2">
            <SectionTitle>Appointment</SectionTitle>
            <Badge
              tone={
                item.status === 'completed'
                  ? 'success'
                  : item.status === 'cancelled' || item.status === 'no-show'
                    ? 'danger'
                    : 'warning'
              }
            >
              {item.status}
            </Badge>
          </View>
          <CardRow>
            <Caption>When</Caption>
            <Text className="text-right text-sm font-medium text-foreground">
              {formatDateTime(item.scheduledFor)}
            </Text>
          </CardRow>
          <CardRow>
            <Caption>Slot</Caption>
            <Text className="text-sm text-foreground">{item.slot}</Text>
          </CardRow>
          <CardRow>
            <Caption>Payment</Caption>
            <Text className="text-sm capitalize text-foreground">
              {item.paymentState ?? 'confirmed'}
            </Text>
          </CardRow>
          <CardRow>
            <Caption>Pass credit</Caption>
            <Text className="text-sm capitalize text-foreground">{item.creditState}</Text>
          </CardRow>
          {item.notes ? (
            <View className="mt-2 rounded-xl border border-border bg-secondary/30 p-3">
              <Caption>Customer note</Caption>
              <Text className="text-sm text-foreground">{item.notes}</Text>
            </View>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="gap-2">
          <SectionTitle>Customer</SectionTitle>
          <Text className="text-sm font-semibold text-foreground">
            {item.customerName ?? 'Guest customer'}
          </Text>
          {item.customerPhone ? (
            <Button
              variant="outline"
              onPress={() => void Linking.openURL(`tel:${item.customerPhone}`)}
            >
              <Text className="font-medium text-foreground">Call {item.customerPhone}</Text>
            </Button>
          ) : null}
          {item.customerEmail ? <Caption>{item.customerEmail}</Caption> : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="gap-2">
          <SectionTitle>Property location</SectionTitle>
          <Text className="text-sm text-foreground">
            {item.address ?? item.district ?? item.propertyTitle}
          </Text>
          {item.meetingPoint ? (
            <Caption>
              Meet at {item.meetingPoint.label}
              {item.meetingPoint.instructions ? ` · ${item.meetingPoint.instructions}` : ''}
            </Caption>
          ) : null}
          {item.navigationUrl ? (
            <Button variant="outline" onPress={() => void Linking.openURL(item.navigationUrl!)}>
              <Text className="font-medium text-foreground">Open directions</Text>
            </Button>
          ) : null}
          {!item.isExact ? (
            <Caption>
              The location is approximate until payment and confirmation allow the exact address.
            </Caption>
          ) : null}
        </CardContent>
      </Card>

      {item.status === 'requested' || item.status === 'rescheduled' ? (
        <Card>
          <CardContent className="gap-2">
            <SectionTitle>Confirm this viewing</SectionTitle>
            {awaitingPayment ? (
              <Caption>
                The customer has not paid yet, so the viewing cannot be confirmed. The server will
                confirm it when payment clears.
              </Caption>
            ) : null}
            <Button
              disabled={busy || awaitingPayment}
              onPress={() =>
                void runAction(
                  () => confirmAgentViewing(item.id),
                  'The customer has been told the viewing is confirmed.',
                )
              }
            >
              <Text className="font-semibold text-primary-foreground">
                {busy ? 'Saving…' : 'Confirm the viewing'}
              </Text>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {item.status === 'confirmed' ? (
        <Button
          disabled={busy}
          onPress={() =>
            void runAction(() => startAgentViewing(item.id), 'Viewing marked as under way.')
          }
        >
          <Text className="font-semibold text-primary-foreground">Start the viewing</Text>
        </Button>
      ) : null}

      {item.status === 'confirmed' || item.status === 'in-progress' ? (
        <Card>
          <CardContent className="gap-2">
            <SectionTitle>Attendance</SectionTitle>
            <Caption>
              Record what happened so the customer's pass balance and follow-up state are accurate.
            </Caption>
            <Button
              variant="outline"
              disabled={busy}
              onPress={() =>
                void runAction(
                  () => recordAgentViewingAttendance(item.id, true),
                  'Viewing marked as completed.',
                )
              }
            >
              <Text className="font-medium text-foreground">Customer attended</Text>
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onPress={() =>
                void runAction(
                  () => recordAgentViewingAttendance(item.id, false),
                  'Viewing marked as a no-show.',
                )
              }
            >
              <Text className="font-medium text-primary-foreground">Customer did not attend</Text>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {item.status === 'completed' || item.status === 'no-show' ? (
        <Card>
          <CardContent className="gap-2">
            <SectionTitle>Add a follow-up</SectionTitle>
            <Input
              label="Task"
              value={followUp}
              onChangeText={setFollowUp}
              placeholder="Call the customer tomorrow"
            />
            <Button
              disabled={busy || !followUp.trim()}
              onPress={() =>
                void runAction(async () => {
                  await addAgentViewingFollowUp(item.id, followUp.trim());
                  setFollowUp('');
                }, 'Follow-up added to your schedule.')
              }
            >
              <Text className="font-semibold text-primary-foreground">Add follow-up</Text>
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </WorkspaceScreen>
  );
}
