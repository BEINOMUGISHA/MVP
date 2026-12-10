import { View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Stat, StatRow } from '@/components/ui/layout';
import { Text, Caption } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency, formatDate } from '@/lib/format';
import { listRentInvoices } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The rent invoices.
 *
 * What has been charged, what has been paid and what is still owing — the
 * three numbers that decide whether the month has been a good one.
 */
export default function WorkspacePaymentsScreen() {
  const invoices = useAgencyData((agencyId) => listRentInvoices(agencyId));

  const totals = (invoices.data ?? []).reduce(
    (sum, invoice) => {
      if (invoice.status === 'paid') {
        sum.paid += invoice.amount;
      } else if (invoice.status === 'overdue') {
        sum.overdue += invoice.amount;
      } else {
        sum.outstanding += invoice.amount;
      }

      return sum;
    },
    { paid: 0, overdue: 0, outstanding: 0 },
  );

  return (
    <WorkspaceScreen title="Payments" subtitle="The rent your agency has charged.">
      {invoices.loading ? <LoadingState label="Loading the invoices…" /> : null}
      {invoices.error ? <ErrorState message={invoices.error} onRetry={invoices.reload} /> : null}

      {invoices.data && invoices.data.length > 0 ? (
        <>
          <StatRow>
            <Stat>
              <Text className="text-lg font-bold text-success">{formatCurrency(totals.paid)}</Text>
              <Caption>Paid</Caption>
            </Stat>
            <Stat>
              <Text className="text-lg font-bold text-destructive">
                {formatCurrency(totals.overdue)}
              </Text>
              <Caption>Overdue</Caption>
            </Stat>
          </StatRow>
          <StatRow>
            <Stat>
              <Text className="text-lg font-bold text-foreground">
                {formatCurrency(totals.outstanding)}
              </Text>
              <Caption>Outstanding</Caption>
            </Stat>
          </StatRow>

          <View className="gap-2">
            {invoices.data.map((invoice) => (
              <Card key={invoice.id}>
                <CardContent className="gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="flex-1 text-sm font-semibold text-foreground">
                      {invoice.propertyTitle ?? 'Rent'}
                    </Text>
                    <Badge
                      tone={
                        invoice.status === 'paid'
                          ? 'success'
                          : invoice.status === 'overdue'
                            ? 'danger'
                            : 'neutral'
                      }
                    >
                      {invoice.status}
                    </Badge>
                  </View>
                  {invoice.tenantName ? <Caption>{invoice.tenantName}</Caption> : null}
                  <CardRow>
                    <Caption>Period</Caption>
                    <Text className="text-sm text-foreground">{invoice.period}</Text>
                  </CardRow>
                  <CardRow>
                    <Caption>Amount</Caption>
                    <Text className="text-sm font-semibold text-foreground">
                      {formatCurrency(invoice.amount)}
                    </Text>
                  </CardRow>
                  <CardRow>
                    <Caption>Due</Caption>
                    <Text className="text-sm text-foreground">{formatDate(invoice.dueDate)}</Text>
                  </CardRow>
                </CardContent>
              </Card>
            ))}
          </View>
        </>
      ) : null}

      {invoices.data && invoices.data.length === 0 ? (
        <EmptyState
          title="No invoices yet"
          description="An invoice appears when rent is charged on a lease."
        />
      ) : null}
    </WorkspaceScreen>
  );
}
