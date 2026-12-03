import { useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text as MutedText } from '@/components/ui/text';

export default function PropertyDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4">
      <View className="aspect-[16/10] w-full items-center justify-center rounded-xl bg-muted">
        <MutedText className="text-sm">No photo yet</MutedText>
      </View>

      <Text className="text-xl font-semibold text-foreground">Property details</Text>
      <MutedText className="text-sm">Listing id: {id ?? 'unknown'}</MutedText>

      <Button>
        <Text className="font-medium text-primary-foreground">Contact agent</Text>
      </Button>
    </ScrollView>
  );
}
