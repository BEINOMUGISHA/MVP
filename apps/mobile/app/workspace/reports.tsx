import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Stat, StatRow } from '@/components/ui/layout';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { formatCurrency } from '@/lib/format';
import { hasConvexBackend } from '@/lib/convex';
import { getAgencyOverview } from '@/lib/workspace';

import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData, useLiveAgencyOverview } from '@/features/workspace/use-agency-data';
import type { AsyncState } from '@/hooks/use-async';

type Overview = NonNullable<Awaited<ReturnType<typeof getAgencyOverview>>>;

/**
 * The agency's reports.
 *
 * The overview figures, over the same month the website's reports cover.
 */
export default function WorkspaceReportsScreen() {
  return hasConvexBackend ? <LiveReportsScreen /> : <ReportsScreenFallback />;
}

function LiveReportsScreen() {
  const overview = useLiveAgencyOverview();

  return <ReportsContent overview={overview} />;
}

function ReportsScreenFallback() {
  const overview = useAgencyData((agencyId) => getAgencyOverview(agencyId));

  return <ReportsContent overview={overview} />;
}

function ReportsContent({ overview }: { overview: AsyncState<Overview> }) {
  return (
    <WorkspaceScreen title="Reports" subtitle="How the agency is doing.">
      {overview.loading ? <LoadingState label="Loading the report…" /> : null}
      {overview.error ? <ErrorState message={overview.error} onRetry={overview.reload} /> : null}

      {overview.data ? (
        <>
          <StatRow>
            <Stat>
              <Text className="text-lg font-bold text-foreground">
                {overview.data.totalProperties}
              </Text>
              <Caption>Listings</Caption>
            </Stat>
            <Stat>
              <Text className="text-lg font-bold text-foreground">
                {overview.data.totalTenants}
              </Text>
              <Caption>Tenants</Caption>
            </Stat>
          </StatRow>

          <StatRow>
            <Stat>
              <Text className="text-lg font-bold text-foreground">
                {overview.data.totalEnquiries}
              </Text>
              <Caption>Enquiries</Caption>
            </Stat>
            <Stat>
              <Text className="text-lg font-bold text-foreground">
                {overview.data.totalViewings}
              </Text>
              <Caption>Viewings</Caption>
            </Stat>
          </StatRow>

          <Card>
            <CardContent className="gap-1">
              <SectionTitle>Money</SectionTitle>
              <CardRow>
                <Caption>Revenue</Caption>
                <Text className="text-sm text-foreground">
                  {formatCurrency(overview.data.totalRevenue)}
                </Text>
              </CardRow>
              <CardRow>
                <Caption>Outstanding rent</Caption>
                <Text className="text-sm text-foreground">
                  {formatCurrency(overview.data.outstandingRent)}
                </Text>
              </CardRow>
              <CardRow>
                <Caption>In arrears</Caption>
                <Text className="text-sm text-destructive">
                  {formatCurrency(overview.data.arrears)}
                </Text>
              </CardRow>
              <CardRow>
                <Caption>Commission earned</Caption>
                <Text className="text-sm text-foreground">
                  {formatCurrency(overview.data.commissionEarned)}
                </Text>
              </CardRow>
              <CardRow>
                <Caption>Commission pending</Caption>
                <Text className="text-sm text-foreground">
                  {formatCurrency(overview.data.commissionPending)}
                </Text>
              </CardRow>
              <CardRow>
                <Caption>Conversion rate</Caption>
                <Text className="text-sm text-foreground">{overview.data.conversionRate}%</Text>
              </CardRow>
            </CardContent>
          </Card>
        </>
      ) : null}
    </WorkspaceScreen>
  );
}
