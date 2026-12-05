import {
  Building2,
  CalendarDays,
  FileText,
  Home,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  type LucideIcon,
  Map,
  Receipt,
  Settings,
  TicketCheck,
  Users,
  Wallet,
} from 'lucide-react';

/**
 * Navigation model.
 *
 * One definition drives the public header, the dashboard sidebar and the
 * mobile tab bar, so a route never appears in one surface and not the other.
 */

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Short badge, e.g. a pending count. */
  count?: number;
  /** Requires an authenticated agency role. */
  private?: boolean;
}

/**
 * Primary marketing navigation.
 *
 * The first three entries are the two things a visitor comes here to do —
 * buy or rent — plus the land and commercial category, which is a large
 * market in Uganda that deserves its own door.
 */
export const PRIMARY_NAV: NavItem[] = [
  { label: 'Buy', href: '/listings?transactionType=sale', icon: Home },
  { label: 'Rent', href: '/listings?transactionType=rent', icon: KeyRound },
  { label: 'Land & commercial', href: '/listings?propertyType=land', icon: Map },
  { label: 'Agencies', href: '/agencies', icon: Building2 },
  { label: 'Viewing passes', href: '/viewing-pass', icon: TicketCheck },
  { label: 'About us', href: '/about', icon: LifeBuoy },
];

/** The secondary navigation shown in the footer and the mobile panel. */
export const SECONDARY_NAV: NavItem[] = [
  { label: 'Customer support', href: '/support', icon: LifeBuoy },
  { label: 'Contact us', href: '/contact', icon: FileText },
  { label: 'About us', href: '/about', icon: Building2 },
  { label: 'Viewing passes', href: '/viewing-pass', icon: TicketCheck },
  { label: 'Multi-property passes', href: '/passes', icon: TicketCheck },
  { label: 'My wallet', href: '/wallet', icon: Wallet },
  { label: 'My viewings', href: '/viewings', icon: CalendarDays },
];

/** Agency dashboard navigation, grouped into sections. */
export const DASHBOARD_NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Overview',
    items: [{ label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    section: 'Portfolio',
    items: [
      { label: 'Properties', href: '/dashboard/properties', icon: Building2 },
      { label: 'Tenants', href: '/dashboard/tenants', icon: Users },
      { label: 'Rent roll', href: '/dashboard/rent-roll', icon: Wallet },
    ],
  },
  {
    section: 'Operations',
    items: [
      { label: 'Agreements', href: '/dashboard/agreements', icon: FileText },
      { label: 'Viewing passes', href: '/dashboard/viewing-passes', icon: TicketCheck },
      { label: 'Viewings', href: '/dashboard/viewings', icon: CalendarDays },
      { label: 'Settings', href: '/dashboard/settings', icon: Settings },
      { label: 'Help centre', href: '/help', icon: LifeBuoy },
    ],
  },
  {
    section: 'Platform',
    items: [{ label: 'Payments', href: '/dashboard/payments', icon: Receipt }],
  },
];

/** Mobile tab bar — the five things a user does most often. */
export const MOBILE_TABS: NavItem[] = [
  { label: 'Home', href: '/', icon: Home },
  { label: 'Search', href: '/listings', icon: KeyRound },
  { label: 'Manage', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Agencies', href: '/agencies', icon: Building2 },
];
