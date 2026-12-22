import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Link, useRouter } from 'expo-router';

import { Button, FullWidthButton } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { mobileRouteFor } from '@/lib/destination';
import { useSession } from '@/providers/session-provider';
import { ROLE_GUIDANCE } from '@webinfo-net/shared';

const MOBILE_SHORTCUTS: Record<string, { label: string; href: string; icon: string }[]> = {
  customer: [
    { label: 'Explore homes', href: '/(tabs)/explore', icon: 'search' },
    { label: 'Saved homes', href: '/(tabs)/saved', icon: 'heart' },
    { label: 'My viewings', href: '/viewings', icon: 'calendar' },
  ],
  buyer: [
    { label: 'Explore homes', href: '/(tabs)/explore', icon: 'search' },
    { label: 'Compare homes', href: '/compare', icon: 'bar-chart-2' },
    { label: 'My deals', href: '/deals', icon: 'file-text' },
  ],
  'property-seeker': [
    { label: 'Explore homes', href: '/(tabs)/explore', icon: 'search' },
    { label: 'Saved homes', href: '/(tabs)/saved', icon: 'heart' },
    { label: 'My viewings', href: '/viewings', icon: 'calendar' },
  ],
  tenant: [
    { label: 'My tenancy', href: '/tenancy', icon: 'home' },
    { label: 'My viewings', href: '/viewings', icon: 'calendar' },
    { label: 'Get help', href: '/support', icon: 'help-circle' },
  ],
  landlord: [
    { label: 'My properties', href: '/landlord-dashboard', icon: 'home' },
    { label: 'Verify tenants', href: '/landlord-tenants', icon: 'users' },
    { label: 'Get help', href: '/support', icon: 'help-circle' },
  ],
  agent: [
    { label: 'Find an agency', href: '/agencies', icon: 'briefcase' },
    { label: 'My profile', href: '/(tabs)/profile', icon: 'user' },
    { label: 'Get help', href: '/support', icon: 'help-circle' },
  ],
  'agency-owner': [
    { label: 'Workspace', href: '/workspace', icon: 'grid' },
    { label: 'Properties', href: '/workspace/properties', icon: 'home' },
    { label: 'Team', href: '/workspace/team', icon: 'users' },
  ],
  'agency-admin': [
    { label: 'Workspace', href: '/workspace', icon: 'grid' },
    { label: 'Properties', href: '/workspace/properties', icon: 'home' },
    { label: 'Team', href: '/workspace/team', icon: 'users' },
  ],
  'agency-manager': [
    { label: 'Workspace', href: '/workspace', icon: 'grid' },
    { label: 'Properties', href: '/workspace/properties', icon: 'home' },
    { label: 'Leads', href: '/workspace/leads', icon: 'users' },
  ],
  'property-manager': [
    { label: 'Workspace', href: '/workspace', icon: 'grid' },
    { label: 'Properties', href: '/workspace/properties', icon: 'home' },
    { label: 'Maintenance', href: '/workspace/maintenance', icon: 'tool' },
  ],
  'platform-admin': [{ label: 'Profile', href: '/(tabs)/profile', icon: 'user' }],
  'platform-super-admin': [{ label: 'Profile', href: '/(tabs)/profile', icon: 'user' }],
  'platform-support-admin': [{ label: 'Profile', href: '/(tabs)/profile', icon: 'user' }],
};

/** Optional, three-screen first-use guide. A permanent link lives in Profile. */
export default function GettingStartedScreen() {
  const router = useRouter();
  const { user, dashboard } = useSession();
  const role = user?.role ?? 'customer';
  const guidance = ROLE_GUIDANCE[role as keyof typeof ROLE_GUIDANCE] ?? ROLE_GUIDANCE.customer;
  const shortcuts = MOBILE_SHORTCUTS[role] ?? MOBILE_SHORTCUTS.customer!;
  const [step, setStep] = useState(0);
  const destination = mobileRouteFor(dashboard);

  const pages = [
    { title: `Welcome, ${guidance.title.toLowerCase()}`, body: guidance.summary, icon: 'home' },
    {
      title: 'Start with one step',
      body: `We recommend: ${guidance.firstAction.label}. You can return to this guide from Profile.`,
      icon: 'compass',
    },
    {
      title: 'Your shortcuts',
      body: 'These are quick ways to reach the places you may use most.',
      icon: 'zap',
    },
  ] as const;
  const current = pages[step] ?? pages[0]!;
  const firstShortcut = shortcuts[0]!;

  const finish = () => router.replace(destination);

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-5 p-4 pb-10">
        <View className="flex-row items-center justify-between">
          <Caption className="font-semibold text-primary">Quick guide · {step + 1} of 3</Caption>
          <Pressable
            accessibilityRole="button"
            onPress={finish}
            className="min-h-11 justify-center px-2"
          >
            <Text className="text-sm font-semibold text-muted-foreground">Skip</Text>
          </Pressable>
        </View>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={`Quick guide, step ${step + 1} of 3`}
          className="h-1.5 overflow-hidden rounded-full bg-secondary"
        >
          <View
            className="h-full rounded-full bg-primary"
            style={{ width: `${((step + 1) / 3) * 100}%` }}
          />
        </View>

        <Card>
          <CardContent className="gap-4 py-7">
            <View className="size-14 items-center justify-center rounded-2xl bg-accent">
              <Feather name={current.icon} size={27} color="#0F6A4F" />
            </View>
            <SectionTitle>{current.title}</SectionTitle>
            <Text className="text-sm leading-6 text-muted-foreground">{current.body}</Text>
            {step === 1 ? (
              <Link href={firstShortcut.href as never} asChild>
                <Button>
                  <Text className="font-semibold text-primary-foreground">
                    {guidance.firstAction.label}
                  </Text>
                  <Feather name="arrow-right" size={17} color="#FFFFFF" />
                </Button>
              </Link>
            ) : null}
            {step === 2 ? (
              <View className="gap-2">
                {shortcuts.map((shortcut) => (
                  <Link key={shortcut.label} href={shortcut.href as never} asChild>
                    <Pressable className="min-h-12 flex-row items-center gap-3 rounded-xl border border-input px-3">
                      <Feather name={shortcut.icon as never} size={17} color="#0F6A4F" />
                      <Text className="flex-1 text-sm font-medium text-foreground">
                        {shortcut.label}
                      </Text>
                      <Feather name="chevron-right" size={17} color="#73817B" />
                    </Pressable>
                  </Link>
                ))}
                {role.startsWith('platform-') ? (
                  <Caption>Platform administration is available on the web.</Caption>
                ) : null}
              </View>
            ) : null}
          </CardContent>
        </Card>

        <View className="flex-row gap-3">
          {step > 0 ? (
            <Button variant="outline" onPress={() => setStep((value) => value - 1)}>
              <Feather name="arrow-left" size={16} color="#23483D" />
              <Text className="font-semibold text-foreground">Back</Text>
            </Button>
          ) : null}
          {step < 2 ? (
            <FullWidthButton className="flex-1" onPress={() => setStep((value) => value + 1)}>
              <Text className="font-semibold text-primary-foreground">Next</Text>
              <Feather name="arrow-right" size={17} color="#FFFFFF" />
            </FullWidthButton>
          ) : (
            <FullWidthButton className="flex-1" onPress={finish}>
              <Text className="font-semibold text-primary-foreground">Go to my home</Text>
              <Feather name="arrow-right" size={17} color="#FFFFFF" />
            </FullWidthButton>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
