import { Link, useRouter } from 'expo-router';
import { Linking, ScrollView, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import {
  AGENCY_ROLES,
  profileEmojiFor,
  ROLE_GUIDANCE,
  type UserRole,
} from '@webinfo-net/shared';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { colors } from '@/lib/colors';
import { useSession } from '@/providers/session-provider';
import { WorkspaceMenu } from '@/features/workspace/workspace-screen';

/**
 * The account menu.
 *
 * It gives each signed-in role a direct route to the work they came to do,
 * while keeping the public discovery links available to everybody.
 */
export default function ProfileScreen() {
  const { user, dashboard, signedIn, restoring, signOut } = useSession();
  const router = useRouter();
  const guidance = ROLE_GUIDANCE[user?.role as UserRole] ?? ROLE_GUIDANCE.customer;
  const awaitingAgency =
    Boolean(user?.role && (AGENCY_ROLES as readonly string[]).includes(user.role)) &&
    dashboard?.kind !== 'agency';
  const accountLinks: Array<{
    href: string;
    label: string;
    icon: keyof typeof Feather.glyphMap;
  }> = (() => {
    if (awaitingAgency) {
      return [
        { href: '/agencies', label: 'Find your agency', icon: 'briefcase' },
        { href: '/guide', label: 'Agency workspace guide', icon: 'book-open' },
        { href: '/support', label: 'Contact support', icon: 'help-circle' },
        { href: '/settings', label: 'Account settings', icon: 'settings' },
      ];
    }

    switch (dashboard?.kind) {
      case 'tenant':
        return [
          { href: '/viewings', label: 'Your viewings', icon: 'calendar' },
          { href: '/passes', label: 'Viewing passes', icon: 'award' },
          { href: '/notifications', label: 'Messages', icon: 'bell' },
          { href: '/settings', label: 'Account settings', icon: 'settings' },
        ];
      case 'landlord':
        return [
          { href: '/notifications', label: 'Notifications', icon: 'bell' },
          { href: '/settings', label: 'Account settings', icon: 'settings' },
        ];
      case 'agency':
        return [
          { href: '/guide', label: 'Workspace guide', icon: 'book-open' },
          { href: '/notifications', label: 'Notifications', icon: 'bell' },
          { href: '/settings', label: 'Account settings', icon: 'settings' },
        ];
      case 'platform':
        return [
          { href: '/guide', label: 'Platform guide', icon: 'book-open' },
          { href: '/settings', label: 'Account settings', icon: 'settings' },
        ];
      default:
        return [
          { href: '/guide', label: 'Quick start guide', icon: 'book-open' },
          { href: '/viewings', label: 'Your viewings', icon: 'calendar' },
          { href: '/deals', label: 'Your deals & final payments', icon: 'file-text' },
          { href: '/passes', label: 'Viewing passes', icon: 'award' },
          { href: '/assistant', label: 'AI property assistant', icon: 'message-circle' },
          { href: '/wallet', label: 'Your wallet', icon: 'credit-card' },
          { href: '/notifications', label: 'Notifications', icon: 'bell' },
          { href: '/saved', label: 'Saved properties', icon: 'heart' },
          { href: '/compare', label: 'Compare properties', icon: 'bar-chart-2' },
          { href: '/settings', label: 'Account settings', icon: 'settings' },
        ];
    }
  })();
  const roleHome = (() => {
    if (awaitingAgency) return { href: '/agencies', label: 'Find my agency' };

    switch (dashboard?.kind) {
      case 'agency':
        return { href: '/workspace', label: 'Open agency workspace' };
      case 'tenant':
        return { href: '/tenancy', label: 'Open my tenancy' };
      case 'landlord':
        return { href: '/landlord-dashboard', label: 'Open my portfolio' };
      case 'platform':
        return { href: '', label: 'Open platform console' };
      default:
        return { href: '/listings', label: 'Explore homes' };
    }
  })();

  // The dashboard the backend chose says whether this person works for an
  // agency. Reading the role off the account instead got the role names
  // wrong, and hid the workspace from the people who work in it.
  const isAgencyStaff = dashboard?.kind === 'agency';

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <Text className="font-display text-[30px] leading-9 font-extrabold tracking-tight text-foreground">
          Profile
        </Text>

        {restoring ? null : signedIn && user ? (
          <Card>
            <CardContent className="flex-row items-center gap-3">
              {user.avatarUrl ? (
                <Image
                  source={{ uri: user.avatarUrl }}
                  contentFit="cover"
                  className="size-14 rounded-full"
                />
              ) : (
                <View className="size-14 items-center justify-center rounded-full bg-emerald-50">
                  <Text className="text-3xl">{profileEmojiFor(user.fullName)}</Text>
                </View>
              )}
              <View className="flex-1 gap-1">
                <SectionTitle>{user.fullName}</SectionTitle>
                <Caption>{user.email ?? user.phone}</Caption>
                {user.role ? <Caption className="capitalize">{user.role}</Caption> : null}
              </View>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="gap-3">
              <SectionTitle>Sign in to manage your account</SectionTitle>
              <Caption>
                Sign in to see your saved properties, your viewings, your tenancy and your
                agency&apos;s listings.
              </Caption>
              <Link href="/sign-in" asChild>
                <Button>
                  <Text className="font-medium text-primary-foreground">Sign in</Text>
                </Button>
              </Link>
              <Link href="/sign-up" asChild>
                <Button variant="outline">
                  <Text className="font-medium text-foreground">Create an account</Text>
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {!restoring && signedIn && user ? (
          <Card className="border-primary/20 bg-accent">
            <CardContent className="gap-3">
              <View className="gap-1">
                <Caption className="uppercase tracking-wide">{guidance.title}</Caption>
                <SectionTitle>{roleHome.label}</SectionTitle>
                <Caption>{guidance.summary}</Caption>
              </View>
              {dashboard?.kind === 'platform' ? (
                <Button
                  onPress={() => {
                    const appUrl = (
                      process.env.EXPO_PUBLIC_APP_URL ?? 'https://webinfo-net.ug'
                    ).replace(/\/$/, '');
                    void Linking.openURL(`${appUrl}/admin`);
                  }}
                >
                  <Text className="font-medium text-primary-foreground">{roleHome.label}</Text>
                </Button>
              ) : (
                <Link href={roleHome.href} asChild>
                  <Button>
                    <Text className="font-medium text-primary-foreground">{roleHome.label}</Text>
                  </Button>
                </Link>
              )}
            </CardContent>
          </Card>
        ) : null}

        {signedIn ? (
          <View className="gap-2">
            <SectionTitle>Your account</SectionTitle>
            {accountLinks.map((item) => (
              <MenuLink key={item.href} {...item} />
            ))}
          </View>
        ) : (
          <View className="gap-2">
            <SectionTitle>Explore</SectionTitle>
            <MenuLink href="/assistant" label="AI property assistant" icon="message-circle" />
            <MenuLink href="/passes" label="Viewing passes" icon="award" />
          </View>
        )}

        {signedIn && user?.role === 'landlord' ? (
          <View className="gap-2">
            <SectionTitle>Landlord workspace</SectionTitle>
            <MenuLink href="/landlord-dashboard" label="Portfolio dashboard" icon="home" />
            <MenuLink href="/landlord-tenants" label="Verify tenants" icon="user-check" />
          </View>
        ) : null}

        {signedIn && user?.role === 'tenant' ? (
          <View className="gap-2">
            <SectionTitle>Tenant dashboard</SectionTitle>
            <MenuLink href="/tenancy" label="My tenancy, rent and maintenance" icon="home" />
          </View>
        ) : null}

        {signedIn && isAgencyStaff ? (
          <View className="gap-2">
            <SectionTitle>Your agency</SectionTitle>
            <WorkspaceMenu />
          </View>
        ) : null}

        <View className="gap-2">
          <SectionTitle>The platform</SectionTitle>
          <MenuLink href="/agencies" label="Agencies" icon="briefcase" />
          <MenuLink href="/map" label="Map" icon="map" />
          <MenuLink href="/pricing" label="Pricing" icon="tag" />
          <MenuLink href="/passes" label="Viewing passes" icon="award" />
          <MenuLink href="/viewing-pass" label="Find my viewing pass" icon="award" />
          <MenuLink href="/support" label="Support" icon="help-circle" />
          <MenuLink href="/contact" label="Contact us" icon="mail" />
          <MenuLink href="/about" label="About" icon="info" />
        </View>

        {signedIn ? (
          <Button
            variant="outline"
            onPress={async () => {
              await signOut();
              router.replace('/(tabs)');
            }}
          >
            <Text className="font-medium text-foreground">Sign out</Text>
          </Button>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

/**
 * One entry in the menu.
 */
function MenuLink({
  href,
  label,
  icon,
}: {
  href: string;
  label: string;
  icon: keyof typeof Feather.glyphMap;
}) {
  return (
    <Link href={href} asChild>
      <Card>
        <CardContent className="flex-row items-center gap-3 py-3">
          <Feather name={icon} size={16} color={colors.brand} />
          <Text className="flex-1 text-sm font-medium text-foreground">{label}</Text>
          <Feather name="chevron-right" size={16} color={colors.muted} />
        </CardContent>
      </Card>
    </Link>
  );
}
