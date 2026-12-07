import { Text } from 'react-native';

import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Stat, StatRow } from '@/components/ui/layout';
import { Caption, SectionTitle } from '@/components/ui/text';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency } from '@/lib/format';
import { getExpenseReport, getIncomeStatement } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/**
 * The agency's financials.
 *
 * What came in, what went out and what is left — over the same month the
 * website's statements cover.
 */
export default function WorkspaceFinancialsScreen() {
  const statements = useAgencyData(async (agencyId) => {
    const [income, expenses] = await Promise.all([
      getIncomeStatement(agencyId),
      getExpenseReport(agencyId),
    ]);

    return { income, expenses };
  });

  return (
    <WorkspaceScreen title="Financials" subtitle="This month, to date.">
      {statements.loading ? <LoadingState label="Loading the figures…" /> : null}
      {statements.error ? (
        <ErrorState message={statements.error} onRetry={statements.reload} />
      ) : null}

      {statements.data ? (
        <>
          <StatRow>
            <Stat>
              <Text className="text-lg font-bold text-success">
                {formatCurrency(statements.data.income.totals.income)}
              </Text>
              <Caption>Income</Caption>
            </Stat>
            <Stat>
              <Text className="text-lg font-bold text-destructive">
                {formatCurrency(statements.data.expenses.totals.expenses)}
              </Text>
              <Caption>Expenses</Caption>
            </Stat>
          </StatRow>
          <StatRow>
            <Stat>
              <Text className="text-lg font-bold text-primary">
                {formatCurrency(statements.data.income.totals.net)}
              </Text>
              <Caption>Net</Caption>
            </Stat>
          </StatRow>

          <Card>
            <CardContent className="gap-1">
              <SectionTitle>Income</SectionTitle>
              {statements.data.income.lines.length > 0 ? (
                statements.data.income.lines.map((line) => (
                  <CardRow key={line.label}>
                    <Caption>{line.label}</Caption>
                    <Text className="text-sm text-foreground">{formatCurrency(line.amount)}</Text>
                  </CardRow>
                ))
              ) : (
                <Caption>Nothing came in this month yet.</Caption>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-1">
              <SectionTitle>Expenses</SectionTitle>
              {statements.data.expenses.lines.length > 0 ? (
                statements.data.expenses.lines.map((line) => (
                  <CardRow key={line.label}>
                    <Caption>{line.label}</Caption>
                    <Text className="text-sm text-foreground">{formatCurrency(line.amount)}</Text>
                  </CardRow>
                ))
              ) : (
                <Caption>Nothing went out this month yet.</Caption>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </WorkspaceScreen>
  );
}
