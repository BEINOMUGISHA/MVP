import { Linking, ScrollView, Text, View } from 'react-native';
import { Link } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle } from '@/components/ui/text';

/**
 * About the platform.
 *
 * The same three points the website's about page makes, in the same words.
 */
const POINTS: Array<{ title: string; description: string }> = [
  {
    title: 'Start with the person looking',
    description:
      'A listing is only worth something to somebody who can see it, understand it and act on it. Every screen on the platform is built around that person.',
  },
  {
    title: 'Trust, but show the working',
    description:
      'Verification, commission rates, arrears and the review history are all visible. A person can see why a listing is the way it is.',
  },
  {
    title: 'Built for Uganda, not adapted to it',
    description:
      'Shillings, Kampala days, mobile money, agents who walk between properties and tenants who pay rent at the end of the month. The platform assumes those things rather than working around them.',
  },
];

export default function AboutScreen() {
  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-1">
          <SectionTitle>About WEB INFO-NET</SectionTitle>
          <Caption>Property agency and management, across Uganda.</Caption>
        </View>

        {POINTS.map((point) => (
          <Card key={point.title}>
            <CardContent className="gap-1">
              <Text className="text-base font-semibold text-foreground">{point.title}</Text>
              <Text className="text-sm text-muted-foreground">{point.description}</Text>
            </CardContent>
          </Card>
        ))}

        <Card>
          <CardContent className="gap-2">
            <Text className="text-base font-semibold text-foreground">Discover us online</Text>
            <Caption>
              Follow new Uganda listings across WhatsApp, Facebook, Instagram, TikTok, and X.
            </Caption>
            <View className="mt-1 flex-row flex-wrap gap-2">
              {[
                { label: 'WhatsApp', url: 'https://wa.me/256772184500' },
                { label: 'Facebook', url: 'https://facebook.com' },
                { label: 'Instagram', url: 'https://instagram.com' },
                { label: 'TikTok', url: 'https://tiktok.com' },
                { label: 'X', url: 'https://x.com' },
              ].map((social) => (
                <Button
                  key={social.label}
                  variant="outline"
                  onPress={() => Linking.openURL(social.url).catch(() => undefined)}
                >
                  <Text className="text-xs font-semibold text-foreground">{social.label}</Text>
                </Button>
              ))}
            </View>
          </CardContent>
        </Card>

        <Link href="/contact" asChild>
          <Card>
            <CardContent className="gap-1">
              <Text className="text-base font-semibold text-foreground">Talk to us</Text>
              <Text className="text-sm text-muted-foreground">
                The office is in Kampala, and somebody reads every message.
              </Text>
            </CardContent>
          </Card>
        </Link>
      </ScrollView>
    </Screen>
  );
}
