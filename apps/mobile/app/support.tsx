import { ScrollView, Text, View } from 'react-native';
import { Link } from 'expo-router';

import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle } from '@/components/ui/text';

/**
 * Customer support.
 *
 * The same topics the website's support page lists, in the same words, so
 * somebody who has read the site knows what to expect here.
 */
const TOPICS: Array<{ title: string; description: string }> = [
  {
    title: 'Viewing passes',
    description:
      'What a pass buys, how the credits are counted, and what happens when a viewing is cancelled.',
  },
  {
    title: 'A listing that is wrong',
    description:
      'A price, a photograph or a detail that does not match reality — tell the agency and we will ask them to correct it.',
  },
  {
    title: 'Reporting a problem',
    description:
      'Maintenance on a property you rent, a viewing that did not happen, or an agency that did not turn up.',
  },
  {
    title: 'Agency accounts',
    description:
      'Getting your agency verified, adding members to your team, publishing your first listing, and what happens during the review.',
  },
  {
    title: 'Rent and leases',
    description:
      'Your rent schedule, your invoices, what counts as arrears, and how a lease is renewed or ended.',
  },
  {
    title: 'Your account',
    description:
      'Signing in, changing your details, what the platform keeps about you and how to have it removed.',
  },
];

export default function SupportScreen() {
  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <SectionTitle>Customer support</SectionTitle>
          <Caption>
            The questions people ask most, answered plainly. If the answer is not here, send us a
            message and a person will read it.
          </Caption>
        </View>

        {TOPICS.map((topic) => (
          <Card key={topic.title}>
            <CardContent className="gap-1">
              <Text className="text-base font-semibold text-foreground">{topic.title}</Text>
              <Text className="text-sm text-muted-foreground">{topic.description}</Text>
            </CardContent>
          </Card>
        ))}

        <Link href="/contact" asChild>
          <Card>
            <CardContent className="gap-1">
              <Text className="text-base font-semibold text-foreground">Contact us</Text>
              <Text className="text-sm text-muted-foreground">
                Send a message and we will come back to you.
              </Text>
            </CardContent>
          </Card>
        </Link>
      </ScrollView>
    </Screen>
  );
}
