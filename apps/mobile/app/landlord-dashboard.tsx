import { Link } from 'expo-router';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { formatCurrency } from '@/lib/format';
import { getMyLandlordPortfolio } from '@/lib/role-dashboard';

/** Signed-in landlord's portfolio home, sourced from the ownership-scoped query. */
export default function LandlordDashboardScreen() {
  const portfolio = useAsync(() => getMyLandlordPortfolio(), []);

  if (portfolio.loading)
    return (
      <Screen>
        <LoadingState label="Loading your properties…" />
      </Screen>
    );
  if (portfolio.error || !portfolio.data) {
    return (
      <Screen>
        <ErrorState
          message={portfolio.error ?? 'Your portfolio could not be loaded.'}
          onRetry={portfolio.reload}
        />
      </Screen>
    );
  }

  const properties = portfolio.data.flatMap((item) => item.properties);
  const income = portfolio.data.reduce((total, item) => total + item.totalIncome, 0);
  const occupied = portfolio.data.reduce((total, item) => total + item.occupiedProperties, 0);

  return (
    <Screen>
      <View className="flex-1 gap-4 p-4">
        <View className="gap-1">
          <Text className="text-2xl font-bold text-foreground">Your property portfolio</Text>
          <Caption>Properties linked to your verified landlord account.</Caption>
        </View>
        <View className="flex-row gap-3">
          <Card className="flex-1">
            <CardContent className="gap-1">
              <Caption>Properties</Caption>
              <Text className="text-xl font-bold text-foreground">{properties.length}</Text>
            </CardContent>
          </Card>
          <Card className="flex-1">
            <CardContent className="gap-1">
              <Caption>Occupied</Caption>
              <Text className="text-xl font-bold text-foreground">{occupied}</Text>
            </CardContent>
          </Card>
        </View>
        <Card>
          <CardContent className="gap-1">
            <Caption>Reported income</Caption>
            <Text className="text-xl font-bold text-primary">{formatCurrency(income)}</Text>
            <Caption>Based on agency statements available to your account.</Caption>
          </CardContent>
        </Card>
        <View className="gap-2">
          <SectionTitle>Your properties</SectionTitle>
          {properties.length ? (
            properties.map((property) => (
              <Card key={property.propertyId}>
                <CardContent className="gap-1">
                  <Text className="font-semibold text-foreground">{property.title}</Text>
                  <Caption>
                    {property.district ?? 'Uganda'} · {property.isOccupied ? 'Occupied' : 'Vacant'}
                  </Caption>
                  <Caption>
                    Rent {formatCurrency(property.rentAmount)} · Income{' '}
                    {formatCurrency(property.income)}
                  </Caption>
                </CardContent>
              </Card>
            ))
          ) : (
            <Card>
              <CardContent className="gap-2">
                <Caption>No properties are linked to your landlord account yet.</Caption>
              </CardContent>
            </Card>
          )}
        </View>
        <Link href="/landlord-tenants" asChild>
          <Button variant="outline">
            <Text className="font-medium text-foreground">Tenant verification</Text>
          </Button>
        </Link>
      </View>
    </Screen>
  );
}
