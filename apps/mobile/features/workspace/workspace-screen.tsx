import { Link, usePathname, useRouter, type Href } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text, Caption } from '@/components/ui/text';
import { colors } from '@/lib/colors';
import { rolePermissions, type Permission } from '@webinfo-net/business-logic';
import { AGENCY_ROLES, type AgencyRole } from '@webinfo-net/shared';
import { useSession } from '@/providers/session-provider';
import { useAsync } from '@/hooks/use-async';
import { getWorkspace } from '@/lib/workspace';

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
        <Text className="font-display text-[27px] leading-8 font-extrabold tracking-tight text-foreground">
          {title}
        </Text>
        {subtitle ? <Caption>{subtitle}</Caption> : null}
      </View>
      {children}
    </View>
  );

  return (
    <Screen>
      <View className="flex-1">
        {scroll ? (
          <ScrollView className="flex-1" contentContainerClassName="p-0 pb-28">
            {body}
          </ScrollView>
        ) : (
          <View className="flex-1">{body}</View>
        )}
        <WorkspaceBottomNav />
      </View>
    </Screen>
  );
}

interface WorkspaceNavItem {
  href: string;
  label: string;
  icon: keyof typeof Feather.glyphMap;
  permission?: Permission;
}

const WORKSPACE_PRIMARY: Record<AgencyRole, WorkspaceNavItem[]> = {
  agent: [
    { href: '/workspace', label: 'Home', icon: 'home' },
    {
      href: '/workspace/properties',
      label: 'Properties',
      icon: 'home',
      permission: 'property:update',
    },
    { href: '/workspace/leads', label: 'Leads', icon: 'users', permission: 'inquiry:respond' },
    { href: '/workspace/diary', label: 'Viewings', icon: 'calendar', permission: 'viewing:manage' },
  ],
  'property-manager': [
    { href: '/workspace', label: 'Home', icon: 'home' },
    {
      href: '/workspace/properties',
      label: 'Properties',
      icon: 'home',
      permission: 'property:update',
    },
    { href: '/workspace/tenants', label: 'Tenants', icon: 'users', permission: 'tenant:manage' },
    {
      href: '/workspace/maintenance',
      label: 'Repairs',
      icon: 'tool',
      permission: 'maintenance:manage',
    },
  ],
  'agency-manager': [
    { href: '/workspace', label: 'Home', icon: 'home' },
    {
      href: '/workspace/properties',
      label: 'Properties',
      icon: 'home',
      permission: 'property:update',
    },
    { href: '/workspace/leads', label: 'Leads', icon: 'users', permission: 'inquiry:respond' },
    { href: '/workspace/diary', label: 'Viewings', icon: 'calendar', permission: 'viewing:manage' },
  ],
  'agency-admin': [
    { href: '/workspace', label: 'Home', icon: 'home' },
    {
      href: '/workspace/properties',
      label: 'Properties',
      icon: 'home',
      permission: 'property:update',
    },
    { href: '/workspace/team', label: 'Team', icon: 'users', permission: 'team:manage' },
    {
      href: '/workspace/leads',
      label: 'Leads',
      icon: 'message-circle',
      permission: 'inquiry:respond',
    },
  ],
  'agency-owner': [
    { href: '/workspace', label: 'Home', icon: 'home' },
    {
      href: '/workspace/properties',
      label: 'Properties',
      icon: 'home',
      permission: 'property:update',
    },
    { href: '/workspace/team', label: 'Team', icon: 'users', permission: 'team:manage' },
    {
      href: '/workspace/leads',
      label: 'Leads',
      icon: 'message-circle',
      permission: 'inquiry:respond',
    },
  ],
};

/** Five-item native navigation that reflects the signed-in agency role. */
function WorkspaceBottomNav() {
  const { user } = useSession();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const role = AGENCY_ROLES.includes(user?.role as AgencyRole)
    ? (user?.role as AgencyRole)
    : 'agent';
  const permissions = new Set(rolePermissions(role));
  const items = WORKSPACE_PRIMARY[role].filter(
    (item) => !item.permission || permissions.has(item.permission),
  );
  const moreActive = pathname === '/workspace/more';

  return (
    <View
      accessibilityRole="tablist"
      className="flex-row items-stretch justify-around border-t border-border bg-card px-2 pt-2"
      style={{ paddingBottom: Math.max(insets.bottom, 8) }}
    >
      {items.map((item) => {
        const active =
          pathname === item.href ||
          (item.href !== '/workspace' && pathname.startsWith(`${item.href}/`));
        return (
          <Link key={item.href} href={item.href as Href} asChild>
            <Pressable
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: active }}
              className={
                active
                  ? 'min-h-12 min-w-14 flex-1 items-center justify-center gap-1 rounded-xl bg-accent px-1'
                  : 'min-h-12 min-w-14 flex-1 items-center justify-center gap-1 rounded-xl px-1'
              }
            >
              <Feather
                name={item.icon}
                size={18}
                color={active ? colors.brand : colors.mutedForeground}
              />
              <Text
                numberOfLines={1}
                className={
                  active
                    ? 'text-[10px] font-semibold text-primary'
                    : 'text-[10px] font-medium text-muted-foreground'
                }
              >
                {item.label}
              </Text>
            </Pressable>
          </Link>
        );
      })}
      <Link href={'/workspace/more' as Href} asChild>
        <Pressable
          accessibilityRole="tab"
          accessibilityLabel="More workspace pages"
          accessibilityState={{ selected: moreActive }}
          className={
            moreActive
              ? 'min-h-12 min-w-14 flex-1 items-center justify-center gap-1 rounded-xl bg-accent px-1'
              : 'min-h-12 min-w-14 flex-1 items-center justify-center gap-1 rounded-xl px-1'
          }
        >
          <Feather
            name="more-horizontal"
            size={18}
            color={moreActive ? colors.brand : colors.mutedForeground}
          />
          <Text
            className={
              moreActive
                ? 'text-[10px] font-semibold text-primary'
                : 'text-[10px] font-medium text-muted-foreground'
            }
          >
            More
          </Text>
        </Pressable>
      </Link>
    </View>
  );
}

/**
 * The workspace menu.
 *
 * The same areas the website's dashboard offers, in the same words.
 */
const AREAS: Array<{
  href: string;
  label: string;
  icon: keyof typeof Feather.glyphMap;
  permission?: Permission;
}> = [
  { href: '/workspace', label: 'Dashboard', icon: 'home' },
  {
    href: '/workspace/properties',
    label: 'Properties',
    icon: 'layers',
    permission: 'property:update',
  },
  { href: '/workspace/diary', label: 'Diary', icon: 'calendar', permission: 'viewing:manage' },
  { href: '/workspace/leads', label: 'Leads', icon: 'user-plus', permission: 'inquiry:respond' },
  {
    href: '/workspace/customers',
    label: 'Customers',
    icon: 'users',
    permission: 'customer:manage',
  },
  {
    href: '/workspace/landlords',
    label: 'Landlords',
    icon: 'briefcase',
    permission: 'landlord:manage',
  },
  { href: '/workspace/tenants', label: 'Tenants', icon: 'home', permission: 'tenant:manage' },
  { href: '/workspace/leases', label: 'Leases', icon: 'file-text', permission: 'lease:manage' },
  {
    href: '/workspace/maintenance',
    label: 'Maintenance',
    icon: 'tool',
    permission: 'maintenance:manage',
  },
  {
    href: '/workspace/payments',
    label: 'Payments',
    icon: 'credit-card',
    permission: 'payment:record',
  },
  { href: '/workspace/rent', label: 'Rent', icon: 'calendar', permission: 'invoice:manage' },
  {
    href: '/workspace/transactions',
    label: 'Transactions',
    icon: 'repeat',
    permission: 'agreement:manage',
  },
  {
    href: '/workspace/commissions',
    label: 'Commissions',
    icon: 'percent',
    permission: 'commission:manage',
  },
  {
    href: '/workspace/commission-rules',
    label: 'Commission rules',
    icon: 'sliders',
    permission: 'commission:manage',
  },
  {
    href: '/workspace/viewing-passes',
    label: 'Viewing passes',
    icon: 'tag',
    permission: 'viewing:manage',
  },
  {
    href: '/workspace/financials',
    label: 'Financials',
    icon: 'trending-up',
    permission: 'report:read',
  },
  { href: '/workspace/reports', label: 'Reports', icon: 'bar-chart-2', permission: 'report:read' },
  { href: '/workspace/team', label: 'Team', icon: 'users', permission: 'team:manage' },
  {
    href: '/workspace/approvals',
    label: 'Approvals',
    icon: 'check-square',
    permission: 'property:publish',
  },
  {
    href: '/workspace/automation',
    label: 'Automation',
    icon: 'zap',
    permission: 'automation:manage',
  },
  {
    href: '/workspace/subscription',
    label: 'Subscription',
    icon: 'award',
    permission: 'subscription:manage',
  },
  { href: '/workspace/settings', label: 'Settings', icon: 'settings', permission: 'agency:update' },
];

/**
 * The grid of workspace areas.
 */
export function WorkspaceMenu() {
  const { user } = useSession();
  const workspace = useAsync(() => getWorkspace(), []);
  const role = workspace.data?.profile.agencyRole ?? user?.role ?? '';
  const roleKnown = AGENCY_ROLES.includes(role as AgencyRole);
  const permissions = new Set(roleKnown ? rolePermissions(role as AgencyRole) : []);
  if (workspace.data?.profile.canManageListings) {
    permissions.add('property:publish');
    permissions.add('property:feature');
  }
  if (workspace.data?.profile.canManageTeam) {
    permissions.add('team:manage');
    permissions.add('agency:update');
  }
  const areas = AREAS.filter(
    (area) => !area.permission || (roleKnown && permissions.has(area.permission)),
  );

  return (
    <View className="flex-row flex-wrap gap-2">
      {areas.map((area) => (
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
