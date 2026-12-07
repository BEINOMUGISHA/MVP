import { Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatRelativeTime } from '@/lib/format';
import { listApprovals } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's approval queue.
 *
 * The things waiting for a decision — a commission, a discount, a listing
 * that needs a second pair of eyes.
 */
export default function WorkspaceApprovalsScreen() {
  const approvals = useAgencyData((agencyId) => listApprovals(agencyId));

  return (
    <WorkspaceScreen title="Approvals" subtitle="What is waiting for a decision.">
      {approvals.loading ? <LoadingState label="Loading the queue…" /> : null}
      {approvals.error ? <ErrorState message={approvals.error} onRetry={approvals.reload} /> : null}

      {approvals.data && approvals.data.length > 0 ? (
        <View className="gap-2">
          {approvals.data.map((approval) => (
            <Card key={approval._id}>
              <CardContent className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-sm font-semibold text-foreground">
                    {approval.title}
                  </Text>
                  <Badge>{approval.status}</Badge>
                </View>
                <Caption className="capitalize">{approval.kind}</Caption>
                {approval.detail ? (
                  <Text className="text-sm text-muted-foreground">{approval.detail}</Text>
                ) : null}
                <Caption>
                  {approval.source ?? 'assistant'} · {formatRelativeTime(approval.createdAt)}
                </Caption>
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {approvals.data && approvals.data.length === 0 ? (
        <EmptyState title="Nothing to approve" description="The queue is empty." />
      ) : null}
    </WorkspaceScreen>
  );
}
