import { Pressable, View } from 'react-native';
import { Link } from 'expo-router';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Text, Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import { listMembers } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's team.
 *
 * Who works there, what they have done and what they have earned — the same
 * record a manager sees on the website.
 */
export default function WorkspaceTeamScreen() {
  const members = useAgencyData((agencyId) => listMembers(agencyId));

  return (
    <WorkspaceScreen title="Team" subtitle="The people who work for your agency.">
      {members.loading ? <LoadingState label="Loading the team…" /> : null}
      {members.error ? <ErrorState message={members.error} onRetry={members.reload} /> : null}

      {members.data && members.data.length > 0 ? (
        <View className="gap-2">
          {members.data.map((member) => (
            <Link
              key={member.id}
              href={{ pathname: '/workspace/agents/[id]', params: { id: member.userId } }}
              asChild
            >
              <Pressable accessibilityRole="button">
                <Card>
                  <CardContent className="gap-1">
                    <View className="flex-row items-center gap-2">
                      <Text className="flex-1 text-sm font-semibold text-foreground">
                        {member.fullName}
                      </Text>
                      <Badge tone={member.isActive ? 'success' : 'neutral'}>
                        {member.isActive ? member.agencyRole : 'inactive'}
                      </Badge>
                    </View>
                    {member.email ? <Caption>{member.email}</Caption> : null}
                    <Caption>Joined {formatDate(member.joinedAt)}</Caption>
                    <CardRow>
                      <Caption>Listings</Caption>
                      <Text className="text-sm text-foreground">{member.properties}</Text>
                    </CardRow>
                    <CardRow>
                      <Caption>Viewings</Caption>
                      <Text className="text-sm text-foreground">{member.viewings}</Text>
                    </CardRow>
                    <CardRow>
                      <Caption>Commission earned</Caption>
                      <Text className="text-sm text-foreground">
                        {formatCurrency(member.commissionEarned)}
                      </Text>
                    </CardRow>
                    <CardRow>
                      <Caption>Commission pending</Caption>
                      <Text className="text-sm text-foreground">
                        {formatCurrency(member.commissionPending)}
                      </Text>
                    </CardRow>
                    <Caption>Open agent record →</Caption>
                  </CardContent>
                </Card>
              </Pressable>
            </Link>
          ))}
        </View>
      ) : null}

      {members.data && members.data.length === 0 ? (
        <EmptyState title="No team members yet" description="Invite your first colleague." />
      ) : null}
    </WorkspaceScreen>
  );
}
