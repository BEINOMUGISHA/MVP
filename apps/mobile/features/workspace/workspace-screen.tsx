import { Link, useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Caption } from '@/components/ui/text';
import { colors } from '@/lib/colors';

/**
 * The shell every workspace screen sits in.
 *
 * The header names the agency, because an agent works inside one agency and
 * every screen belongs to it. The menu is the same on every screen, so the
 * whole workspace can be reached from wherever the agent is.
 */
export function WorkspaceScreen({
  title,
  subtitle,
  children,
  scroll = true,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  scroll?: boolean;
}) {
  const body = (
    <View className="gap-4 p-4 pb-10">
      <View className="gap-1">
        <Text className="text-2xl font-bold text-foreground">{title}</Text>
        {subtitle ? <Caption>{subtitle}</Caption> : null}
      </View>
      {children}
    </View>
  );

  return (
    <Screen>
      {scroll ? (
        <ScrollView className="flex-1" contentContainerClassName="p-0">
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </Screen>
  );
}

/**
 * The workspace menu.
 *
 * The same areas the website's dashboard offers, in the same words.
 */
const AREAS: Array<{ href: string; label: string; icon: keyof typeof Feather.glyphMap }> = [
  { href: '/workspace', label: 'Dashboard', icon: 'home' },
  { href: '/workspace/properties', label: 'Properties', icon: 'layers' },
  { href: '/workspace/diary', label: 'Diary', icon: 'calendar' },
  { href: '/workspace/leads', label: 'Leads', icon: 'user-plus' },
  { href: '/workspace/customers', label: 'Customers', icon: 'users' },
  { href: '/workspace/landlords', label: 'Landlords', icon: 'briefcase' },
  { href: '/workspace/tenants', label: 'Tenants', icon: 'home' },
  { href: '/workspace/leases', label: 'Leases', icon: 'file-text' },
  { href: '/workspace/maintenance', label: 'Maintenance', icon: 'tool' },
  { href: '/workspace/payments', label: 'Payments', icon: 'credit-card' },
  { href: '/workspace/rent', label: 'Rent', icon: 'calendar' },
  { href: '/workspace/transactions', label: 'Transactions', icon: 'repeat' },
  { href: '/workspace/commissions', label: 'Commissions', icon: 'percent' },
  { href: '/workspace/financials', label: 'Financials', icon: 'trending-up' },
  { href: '/workspace/reports', label: 'Reports', icon: 'bar-chart-2' },
  { href: '/workspace/team', label: 'Team', icon: 'users' },
  { href: '/workspace/approvals', label: 'Approvals', icon: 'check-square' },
  { href: '/workspace/automation', label: 'Automation', icon: 'zap' },
  { href: '/workspace/subscription', label: 'Subscription', icon: 'award' },
  { href: '/workspace/settings', label: 'Settings', icon: 'settings' },
];

/**
 * The grid of workspace areas.
 */
export function WorkspaceMenu() {
  return (
    <View className="flex-row flex-wrap gap-2">
      {AREAS.map((area) => (
        <Link key={area.href} href={area.href} asChild>
          <Pressable
            accessibilityRole="button"
            className="w-[31%] items-center gap-1 rounded-lg border border-border bg-card px-2 py-3"
          >
            <Feather name={area.icon} size={16} color={colors.brand} />
            <Text className="text-center text-[11px] font-medium text-foreground">
              {area.label}
            </Text>
          </Pressable>
        </Link>
      ))}
    </View>
  );
}

/**
 * A card that opens something else.
 */
export function WorkspaceLink({
  href,
  title,
  detail,
}: {
  href: string;
  title: string;
  detail?: string;
}) {
  const router = useRouter();

  return (
    <Card onTouchEnd={() => router.push(href)}>
      <CardContent className="flex-row items-center gap-3 py-3">
        <View className="flex-1 gap-0.5">
          <Text className="text-sm font-medium text-foreground">{title}</Text>
          {detail ? <Caption>{detail}</Caption> : null}
        </View>
        <Feather name="chevron-right" size={16} color={colors.muted} />
      </CardContent>
    </Card>
  );
}
