import { View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Text, Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatRelativeTime } from '@/lib/format';
import { listLeads } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's leads.
 *
 * The people who have asked about a property and have not yet been through
 * a viewing — the people an agent should be calling.
 */
export default function WorkspaceLeadsScreen() {
  const leads = useAgencyData((agencyId) => listLeads(agencyId));

  return (
    <WorkspaceScreen title="Leads" subtitle="The people waiting to hear from you.">
      {leads.loading ? <LoadingState label="Loading your leads…" /> : null}
      {leads.error ? <ErrorState message={leads.error} onRetry={leads.reload} /> : null}

      {leads.data && leads.data.length > 0 ? (
        <View className="gap-2">
          {leads.data.map((lead) => (
            <Card key={lead.id}>
              <CardContent className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-sm font-semibold text-foreground">
                    {lead.fullName}
                  </Text>
                  {lead.stage ? <Badge>{lead.stage}</Badge> : null}
                </View>
                {lead.phone ? <Caption>{lead.phone}</Caption> : null}
                {lead.email ? <Caption>{lead.email}</Caption> : null}
                {lead.budgetMax ? (
                  <Caption>Budget up to {formatCurrency(lead.budgetMax)}</Caption>
                ) : null}
                <Caption>
                  {lead.inquiryCount} enquiries · {lead.viewingCount} viewings · last active{' '}
                  {formatRelativeTime(lead.lastActivityAt)}
                </Caption>
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {leads.data && leads.data.length === 0 ? (
        <EmptyState
          title="No leads yet"
          description="A lead appears when somebody asks about one of your listings."
        />
      ) : null}
    </WorkspaceScreen>
  );
}
