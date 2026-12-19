import { Link, useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { profileEmojiFor } from '@webinfo-net/shared';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { colors } from '@/lib/colors';
import { useSession } from '@/providers/session-provider';

/**
 * The account menu.
 *
 * It holds the same places the website holds: the customer's account on one
 * side and the agency's workspace on the other. Which of the two somebody
 * sees depends on what they are — a customer, an agent, or a visitor who has
 * not signed in at all.
 */
export default function ProfileScreen() {
  const { user, dashboard, signedIn, restoring, signOut } = useSession();
  const router = useRouter();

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

        {signedIn ? (
          <View className="gap-2">
            <SectionTitle>Your account</SectionTitle>
            <MenuLink href="/guide" label="Quick start guide" icon="book-open" />
            <MenuLink href="/viewings" label="Your viewings" icon="calendar" />
            <MenuLink href="/deals" label="Your deals & final payments" icon="file-text" />
            <MenuLink href="/passes" label="Viewing passes" icon="award" />
            <MenuLink href="/assistant" label="AI property assistant" icon="message-circle" />
            <MenuLink href="/tenancy" label="Your tenancy" icon="home" />
            <MenuLink href="/wallet" label="Your wallet" icon="credit-card" />
            <MenuLink href="/notifications" label="Notifications" icon="bell" />
            <MenuLink href="/saved" label="Saved properties" icon="heart" />
            <MenuLink href="/compare" label="Compare properties" icon="bar-chart-2" />
            <MenuLink href="/settings" label="Account settings" icon="settings" />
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
            <MenuLink href="/workspace" label="Dashboard" icon="home" />
            <MenuLink href="/workspace/properties" label="Properties" icon="layers" />
            <MenuLink href="/workspace/diary" label="Diary" icon="calendar" />
            <MenuLink href="/workspace/leads" label="Leads" icon="user-plus" />
            <MenuLink href="/workspace/tenants" label="Tenants" icon="users" />
            <MenuLink href="/workspace/leases" label="Leases" icon="file-text" />
            <MenuLink href="/workspace/maintenance" label="Maintenance" icon="tool" />
            <MenuLink href="/workspace/payments" label="Payments" icon="credit-card" />
            <MenuLink href="/workspace/transactions" label="Transactions" icon="repeat" />
            <MenuLink href="/workspace/commissions" label="Commissions" icon="percent" />
            <MenuLink href="/workspace/financials" label="Financials" icon="trending-up" />
            <MenuLink href="/workspace/reports" label="Reports" icon="bar-chart-2" />
            <MenuLink href="/workspace/team" label="Team" icon="users" />
            <MenuLink href="/workspace/subscription" label="Subscription" icon="award" />
            <MenuLink href="/workspace/settings" label="Settings" icon="settings" />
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
