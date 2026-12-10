import { ScrollView, View } from 'react-native';
import { Link } from 'expo-router';

import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { getComparison } from '@/lib/catalogue';

/**
 * The comparison.
 *
 * The rows come from the backend, which scores the comparison itself, so the
 * phone and the website say the same thing about which properties differ.
 */
export default function CompareScreen() {
  const comparison = useAsync(() => getComparison(), []);

  if (comparison.loading) {
    return (
      <Screen>
        <LoadingState label="Loading the comparison…" />
      </Screen>
    );
  }

  if (comparison.error) {
    return (
      <Screen>
        <ErrorState message={comparison.error} onRetry={comparison.reload} />
      </Screen>
    );
  }

  const { properties, rows } = comparison.data ?? { properties: [], rows: [] };

  if (properties.length === 0) {
    return (
      <Screen>
        <ScrollView className="flex-1" contentContainerClassName="p-4">
          <EmptyState
            title="Nothing to compare yet"
            description="Add a property to the comparison and another one beside it, and the differences are laid out side by side."
            action={{ label: 'Browse the listings', onPress: () => undefined }}
          />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <SectionTitle>Compare</SectionTitle>
          <Caption>{properties.length} properties side by side.</Caption>
        </View>

        <View className="flex-row gap-2">
          {properties.map((property) => (
            <Link key={property.id} href={`/property/${property.slug}`} asChild>
              <Card className="flex-1">
                <CardContent className="gap-1">
                  <Text className="text-sm font-semibold text-foreground" numberOfLines={2}>
                    {property.title}
                  </Text>
                </CardContent>
              </Card>
            </Link>
          ))}
        </View>

        {rows.map((row) => (
          <Card key={row.field}>
            <CardContent className="gap-2">
              <Text className="text-sm font-semibold text-foreground">{row.label}</Text>
              <View className="flex-row gap-2">
                {row.values.map((value, index) => (
                  <Text
                    key={`${row.field}-${index}`}
                    className="flex-1 text-sm text-muted-foreground"
                    numberOfLines={2}
                  >
                    {value === null || value === undefined || value === '' ? '—' : String(value)}
                  </Text>
                ))}
              </View>
            </CardContent>
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}
