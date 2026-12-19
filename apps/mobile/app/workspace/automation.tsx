import { Pressable, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Text, Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatRelativeTime } from '@/lib/format';
import { getAgencyId, listWorkflows, setWorkflowActive } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';
import {
  useWorkspaceAction,
  WorkspaceActionNotice,
} from '@/features/workspace/use-workspace-action';

/**
 * The agency's automated workflows.
 *
 * A workflow does something on a trigger — reminding a tenant, chasing an
 * enquiry — and the screen is where a workflow is switched on or off.
 */
export default function WorkspaceAutomationScreen() {
  const workflows = useAgencyData((agencyId) => listWorkflows(agencyId));
  const action = useWorkspaceAction();

  const toggle = async (workflowId: string, kind: string, isEnabled: boolean) => {
    const saved = await action.run(
      workflowId,
      async () => {
        const agencyId = await getAgencyId();
        await setWorkflowActive(agencyId, workflowId, kind, isEnabled);
      },
      `Automation turned ${isEnabled ? 'on' : 'off'}.`,
      'Could not update this automation. Try again.',
    );
    if (saved) workflows.reload();
  };

  return (
    <WorkspaceScreen title="Automation" subtitle="The work your agency does on its own.">
      {workflows.loading ? <LoadingState label="Loading the workflows…" /> : null}
      {workflows.error ? <ErrorState message={workflows.error} onRetry={workflows.reload} /> : null}
      <WorkspaceActionNotice error={action.error} success={action.success} />

      {workflows.data && workflows.data.length > 0 ? (
        <View className="gap-2">
          {workflows.data.map((workflow) => (
            <Card key={workflow._id}>
              <CardContent className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-sm font-semibold capitalize text-foreground">
                    {workflow.kind.replace(/-/g, ' ')}
                  </Text>
                  <Badge tone={workflow.isEnabled ? 'success' : 'neutral'}>
                    {workflow.isEnabled ? 'on' : 'off'}
                  </Badge>
                </View>
                {workflow.delayMinutes ? (
                  <CardRow>
                    <Caption>Waits</Caption>
                    <Text className="text-sm text-foreground">{workflow.delayMinutes} minutes</Text>
                  </CardRow>
                ) : null}
                {workflow.lastRunAt ? (
                  <Caption>Last ran {formatRelativeTime(workflow.lastRunAt)}</Caption>
                ) : (
                  <Caption>Has not run yet.</Caption>
                )}

                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggle(workflow._id, workflow.kind, !workflow.isEnabled)}
                  disabled={action.pendingKey !== null}
                  className="self-start rounded-full border border-input px-3 py-1 disabled:opacity-50"
                >
                  <Text className="text-xs font-medium text-foreground">
                    {action.pendingKey === workflow._id
                      ? 'Saving…'
                      : workflow.isEnabled
                        ? 'Turn off'
                        : 'Turn on'}
                  </Text>
                </Pressable>
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {workflows.data && workflows.data.length === 0 ? (
        <EmptyState
          title="No workflows yet"
          description="A workflow does something on a trigger — a reminder, a chase, a report."
        />
      ) : null}
    </WorkspaceScreen>
  );
}
