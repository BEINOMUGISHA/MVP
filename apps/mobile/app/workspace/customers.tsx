import { Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatRelativeTime } from '@/lib/format';
import { listCustomers } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's customers.
 *
 * Everyone in the agency's book, with what they have done so far.
 */
export default function WorkspaceCustomersScreen() {
  const customers = useAgencyData((agencyId) => listCustomers(agencyId));

  return (
    <WorkspaceScreen title="Customers" subtitle="Everyone in your agency's book.">
      {customers.loading ? <LoadingState label="Loading the customers…" /> : null}
      {customers.error ? <ErrorState message={customers.error} onRetry={customers.reload} /> : null}

      {customers.data && customers.data.length > 0 ? (
        <View className="gap-2">
          {customers.data.map((customer) => (
            <Card key={customer.id}>
              <CardContent className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-sm font-semibold text-foreground">
                    {customer.fullName}
                  </Text>
                  {customer.stage ? <Badge>{customer.stage}</Badge> : null}
                </View>
                {customer.phone ? <Caption>{customer.phone}</Caption> : null}
                {customer.email ? <Caption>{customer.email}</Caption> : null}
                {customer.budgetMax ? (
                  <Caption>Budget up to {formatCurrency(customer.budgetMax)}</Caption>
                ) : null}
                <Caption>
                  {customer.inquiryCount} enquiries · {customer.viewingCount} viewings ·{' '}
                  {customer.offerCount} offers
                </Caption>
                <Caption>Last active {formatRelativeTime(customer.lastActivityAt)}</Caption>
              </CardContent>
            </Card>
          ))}
        </View>
      ) : null}

      {customers.data && customers.data.length === 0 ? (
        <EmptyState
          title="No customers yet"
          description="A customer appears when somebody enquires about one of your listings."
        />
      ) : null}
    </WorkspaceScreen>
  );
}
