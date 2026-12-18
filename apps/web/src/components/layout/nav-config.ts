import {
  BarChart3,
  Building2,
  CalendarDays,
  Contact,
  FileText,
  Handshake,
  Home,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  type LucideIcon,
  Map,
  MessageSquare,
  Percent,
  Plus,
  Receipt,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TicketCheck,
  TrendingUp,
  UserRound,
  Users,
  Wallet,
  Workflow,
  Wrench,
} from 'lucide-react';

import type { Permission } from '@webinfo-net/business-logic';
import type { MessageKey } from '@webinfo-net/shared';

/**
 * Navigation model.
 *
 * One definition drives the public header, the dashboard sidebar and the
 * mobile tab bar, so a route never appears in one surface and not the other.
 *
 * The dashboard navigation is filtered by what the signed-in person may
 * actually do. An agent does not get a link to the agency reports, and a
 * property manager does not get a link to the team — not because the link
 * would be refused, though it would, but because a menu full of doors that
 * do not open is a worse menu than a shorter one.
 */

export interface NavItem {
  label: string;
  labelKey?: MessageKey;
  href: string;
  icon: LucideIcon;
  /** Short badge, e.g. a pending count. */
  count?: number;
  /** Requires an authenticated agency role. */
  private?: boolean;
  /**
   * The permission this item needs.
   *
   * The item is hidden from somebody who does not hold it.
   */
  requires?: Permission;
  /** At least one permission needed, for a role-specific destination. */
  requiresAny?: readonly Permission[];
}

/**
 * Primary marketing navigation.
 *
 * The first three entries are the two things a visitor comes here to do —
 * buy or rent — plus the land and commercial category, which is a large
 * market in Uganda that deserves its own door.
 */
export const PRIMARY_NAV: NavItem[] = [
  { label: 'Buy', labelKey: 'buy', href: '/listings?transactionType=sale', icon: Home },
  { label: 'Rent', labelKey: 'rent', href: '/listings?transactionType=rent', icon: KeyRound },
  { label: 'Land', labelKey: 'land', href: '/listings?propertyType=land', icon: Map },
  {
    label: 'Commercial',
    labelKey: 'commercial',
    href: '/listings?propertyType=commercial-shop',
    icon: Building2,
  },
  {
    label: 'Verified properties',
    labelKey: 'verifiedProperties',
    href: '/listings?verified=true',
    icon: ShieldCheck,
  },
  { label: 'Ask the assistant', labelKey: 'askAssistant', href: '/assistant', icon: Sparkles },
  { label: 'Agencies', labelKey: 'agencies', href: '/agencies', icon: Building2 },
  { label: 'Viewing passes', labelKey: 'viewingPasses', href: '/viewing-pass', icon: TicketCheck },
  { label: 'About us', labelKey: 'about', href: '/about', icon: LifeBuoy },
];

/** The secondary navigation shown in the footer and the mobile panel. */
export const SECONDARY_NAV: NavItem[] = [
  { label: 'My profile', href: '/profile', icon: UserRound },
  { label: 'Saved properties', href: '/saved', icon: Home },
  { label: 'Property comparisons', href: '/compare', icon: BarChart3 },
  { label: 'Viewing requests', href: '/viewings', icon: CalendarDays },
  { label: 'Payments and receipts', href: '/deals', icon: Receipt },
  { label: 'Messages and notifications', href: '/notifications', icon: MessageSquare },
  { label: 'Customer support', href: '/support', icon: LifeBuoy },
  { label: 'Contact us', href: '/contact', icon: FileText },
  { label: 'About us', href: '/about', icon: Building2 },
  { label: 'Agency plans', href: '/pricing', icon: Wallet },
  { label: 'Viewing passes', href: '/viewing-pass', icon: TicketCheck },
  { label: 'Multi-property passes', href: '/passes', icon: TicketCheck },
  { label: 'My wallet', href: '/wallet', icon: Wallet },
];

/** Agency dashboard navigation, grouped into sections. */
export const DASHBOARD_NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Overview',
    items: [
      {
        label: 'Overview',
        href: '/dashboard',
        icon: LayoutDashboard,
        requiresAny: ['report:read', 'property:update'],
      },
      { label: 'Agency workspace', href: '/dashboard/workspace', icon: UserRound },
    ],
  },
  {
    section: 'Properties and listings',
    items: [
      {
        label: 'Properties',
        href: '/dashboard/properties',
        icon: Building2,
        requires: 'report:read',
      },
      {
        label: 'Post a property',
        href: '/dashboard/properties/new',
        icon: Plus,
        requires: 'property:create',
      },
      {
        label: 'Customers',
        href: '/dashboard/customers',
        icon: Contact,
        requires: 'customer:manage',
      },
      { label: 'Leads', href: '/dashboard/leads', icon: BarChart3, requires: 'report:read' },
      {
        label: 'Enquiries',
        href: '/dashboard/enquiries',
        icon: MessageSquare,
        requires: 'inquiry:respond',
      },
      {
        label: 'Landlords',
        href: '/dashboard/landlords',
        icon: Users,
        requires: 'landlord:manage',
      },
      {
        label: 'Tenants',
        href: '/dashboard/tenants',
        icon: UserRound,
        requires: 'tenant:manage',
      },
      {
        label: 'Leases',
        href: '/dashboard/leases',
        icon: KeyRound,
        requires: 'lease:manage',
      },
    ],
  },
  {
    section: 'Staff and operations',
    items: [
      {
        label: 'Viewing calendar',
        href: '/dashboard/viewings',
        icon: CalendarDays,
        requires: 'viewing:manage',
      },
      {
        label: 'Viewing passes',
        href: '/dashboard/viewing-passes',
        icon: TicketCheck,
        requires: 'viewing:manage',
      },
      {
        label: 'Transactions',
        href: '/dashboard/transactions',
        icon: Handshake,
        requires: 'offer:manage',
      },
      {
        label: 'Maintenance',
        href: '/dashboard/maintenance',
        icon: Wrench,
        requires: 'maintenance:manage',
      },
      {
        label: 'Agents and staff',
        href: '/dashboard/agents',
        icon: BarChart3,
        requires: 'report:read',
      },
      { label: 'Team', href: '/dashboard/team', icon: Users, requires: 'team:manage' },
    ],
  },
  {
    section: 'Subscription and billing',
    items: [
      {
        label: 'Rent',
        href: '/dashboard/rent',
        icon: Receipt,
        requires: 'invoice:manage',
      },
      {
        label: 'Performance analytics',
        href: '/dashboard/financials',
        icon: TrendingUp,
        requires: 'report:read',
      },
      {
        label: 'Commissions',
        href: '/dashboard/commissions',
        icon: Percent,
        requires: 'commission:manage',
      },
      {
        label: 'Commission rules',
        href: '/dashboard/commissions/rules',
        icon: SlidersHorizontal,
        requires: 'commission:manage',
      },
      {
        label: 'Payment reports',
        href: '/dashboard/reports',
        icon: Receipt,
        requires: 'report:read',
      },
      {
        label: 'Subscription',
        href: '/dashboard/subscription',
        icon: Wallet,
        requires: 'subscription:manage',
      },
    ],
  },
  {
    section: 'Agency',
    items: [
      {
        label: 'Profile & branding',
        href: '/dashboard/settings',
        icon: Settings,
        requires: 'agency:update',
      },
      { label: 'Help centre', href: '/support', icon: LifeBuoy },
    ],
  },
  {
    section: 'Assistants',
    items: [
      {
        label: 'Assistant',
        href: '/dashboard/ai',
        icon: Sparkles,
        requires: 'ai:use',
      },
      {
        label: 'Approvals',
        href: '/dashboard/approvals',
        icon: ShieldCheck,
        requires: 'ai:approve',
      },
      {
        label: 'Automation',
        href: '/dashboard/automation',
        icon: Workflow,
        requires: 'automation:manage',
      },
    ],
  },
];

/**
 * The dashboard navigation, filtered to what somebody may actually reach.
 *
 * A section with nothing left in it is dropped rather than left as a heading
 * with no links under it.
 */
export function visibleDashboardNav(
  permissions?: readonly Permission[],
): { section: string; items: NavItem[] }[] {
  if (!permissions) return [];

  const held = new Set(permissions);

  return DASHBOARD_NAV.map((group) => ({
    section: group.section,
    items: group.items.filter(
      (item) =>
        (!item.requires || held.has(item.requires)) &&
        (!item.requiresAny || item.requiresAny.some((permission) => held.has(permission))),
    ),
  })).filter((group) => group.items.length > 0);
}

/**
 * The mobile tab bar — the four things a user does most often.
 *
 * The icons are named rather than drawn here, because the tab bar draws its
 * own line-style symbols rather than the general-purpose set the rest of the
 * navigation uses. The names keep the list itself — the labels and, more
 * importantly, the destinations — in one place with the rest of the
 * navigation, so a route cannot end up in the tab bar and nowhere else.
 */
export type MobileTabIcon = 'home' | 'search' | 'dashboard' | 'agencies';

export const MOBILE_TABS: { label: string; href: string; icon: MobileTabIcon }[] = [
  { label: 'Home', href: '/', icon: 'home' },
  { label: 'Search', href: '/listings', icon: 'search' },
  { label: 'Manage', href: '/dashboard', icon: 'dashboard' },
  { label: 'Agencies', href: '/agencies', icon: 'agencies' },
];
