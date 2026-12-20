import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  CreditCard,
  Banknote,
  FileClock,
  Fingerprint,
  Home,
  Landmark,
  LayoutDashboard,
  Receipt,
  Scale,
  Settings,
  ShieldAlert,
  Ticket,
  TrendingUp,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';
import { platformNavigationScopeForRole } from '@/lib/platform-navigation';

import { getPlatformContext } from '@/lib/data/platform-context';

/**
 * The platform administrator's shell.
 *
 * A separate frame from the agency dashboard, because it is a different job:
 * the agency dashboard is one agency's workspace, this is the platform's own
 * view of every agency, every listing and every shilling that crosses the
 * site.
 *
 * The navigation is grouped because there are more areas than a single row
 * can hold, and because the grouping carries meaning: an administrator
 * looking for "the money" should not have to read past agencies and agents
 * to find it.
 */

/** One entry in the administrator's navigation. */
interface AdminNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

/** A group of related areas. */
interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

const ADMIN_NAV: AdminNavGroup[] = [
  {
    label: 'Platform',
    items: [
      { label: 'Overview', href: '/admin', icon: LayoutDashboard },
      { label: 'Analytics', href: '/admin/analytics', icon: TrendingUp },
      { label: 'Revenue', href: '/admin/revenue', icon: Receipt },
    ],
  },
  {
    label: 'Agencies',
    items: [
      { label: 'Agencies', href: '/admin/agencies', icon: Building2 },
      { label: 'Approvals', href: '/admin/approvals', icon: BadgeCheck },
      { label: 'Subscriptions', href: '/admin/subscriptions', icon: CreditCard },
      { label: 'Plans', href: '/admin/plans', icon: Ticket },
    ],
  },
  {
    label: 'Marketplace',
    items: [
      { label: 'Listings', href: '/admin/listings', icon: Home },
      { label: 'Agents', href: '/admin/agents', icon: Fingerprint },
      { label: 'Landlords', href: '/admin/landlords', icon: Landmark },
      { label: 'Viewing passes', href: '/admin/viewing-passes', icon: Ticket },
    ],
  },
  {
    label: 'Money',
    items: [
      { label: 'Payments', href: '/admin/payments', icon: CreditCard },
      { label: 'Billing', href: '/admin/billing', icon: Banknote },
      { label: 'Refunds', href: '/admin/refunds', icon: Receipt },
      { label: 'Disputes', href: '/admin/disputes', icon: Scale },
      { label: 'Commissions', href: '/admin/commissions', icon: Receipt },
    ],
  },
  {
    label: 'People',
    items: [
      { label: 'Users and roles', href: '/admin/users', icon: Users },
      {
        label: 'Verification officers',
        href: '/admin/users?role=platform-support-admin',
        icon: Fingerprint,
      },
    ],
  },
  {
    label: 'Oversight',
    items: [
      { label: 'Trust and verification', href: '/admin/trust', icon: ShieldAlert },
      { label: 'Audit log', href: '/admin/audit', icon: FileClock },
      { label: 'Fraud', href: '/admin/fraud', icon: ShieldAlert },
      { label: 'Security', href: '/admin/security', icon: AlertTriangle },
      { label: 'Settings', href: '/admin/settings', icon: Settings },
    ],
  },
];

/** Investigation destinations available to support and legacy read-only admins. */
const SUPPORT_NAV_HREFS = new Set([
  '/admin',
  '/admin/agencies',
  '/admin/listings',
  '/admin/agents',
  '/admin/landlords',
  '/admin/viewing-passes',
  '/admin/payments',
  '/admin/audit',
]);

export function platformNavigationForRole(role: string | null) {
  const scope = platformNavigationScopeForRole(role);
  if (scope === 'full') return ADMIN_NAV;
  if (scope !== 'support') return [];

  return ADMIN_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => SUPPORT_NAV_HREFS.has(item.href)),
  })).filter((group) => group.items.length > 0);
}

export async function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const context = await getPlatformContext();

  return (
    <AdminFrame context={context} title={title} subtitle={subtitle} actions={actions}>
      {children}
    </AdminFrame>
  );
}

/**
 * The frame, with the context already resolved.
 *
 * It is split so that a page can resolve the context once and pass it down
 * rather than reading it twice.
 */
export function AdminFrame({
  context,
  title,
  subtitle,
  actions,
  children,
}: {
  context: Awaited<ReturnType<typeof getPlatformContext>>;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!context.signedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-canvas px-4">
        <div className="max-w-md rounded-2xl border border-ink-200/80 bg-white p-8 text-center">
          <h1 className="font-display text-h4 font-bold text-ink-900">Sign in to continue</h1>
          <p className="mt-2 text-body-sm text-ink-500">
            The platform administrator&apos;s area is for platform staff.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-block rounded-lg bg-emerald-900 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  if (!context.isPlatformStaff) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-canvas px-4">
        <div className="max-w-md rounded-2xl border border-ink-200/80 bg-white p-8 text-center">
          <h1 className="font-display text-h4 font-bold text-ink-900">
            This area is for platform staff
          </h1>
          <p className="mt-2 text-body-sm text-ink-500">
            Your account does not have platform administrator rights. If you think that is wrong,
            speak to the person who runs the platform.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-block rounded-lg bg-emerald-900 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Go to my dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-canvas">
      <header className="border-b border-ink-200/80 bg-white">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-400">
              {context.role === 'platform-support-admin'
                ? 'Platform support'
                : 'Platform administration'}
            </p>
            <h1 className="mt-1 font-display text-h3 font-bold tracking-[-0.015em] text-ink-900">
              {title}
            </h1>
            {subtitle ? <p className="mt-1 text-body-sm text-ink-500">{subtitle}</p> : null}
          </div>

          <div className="flex items-center gap-3">
            {actions}
            <Link
              href="/getting-started"
              className="rounded-lg px-3 py-2 text-sm font-semibold text-ink-600 hover:bg-ink-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              Quick guide
            </Link>
            <span className="rounded-full bg-ink-100 px-3 py-1.5 text-[12px] font-semibold text-ink-600">
              {context.userName}
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:gap-8 lg:py-8">
        <AdminNavigation role={context.role} />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

/**
 * The grouped navigation.
 *
 * It is a sidebar on a wide screen and a scrollable row of groups on a
 * narrow one, so that the administrator can reach every area from a phone
 * without the page becoming a wall of links.
 */
function AdminNavigation({ role }: { role: string | null }) {
  const groups = platformNavigationForRole(role);

  return (
    <nav aria-label="Platform administration" className="lg:w-56 lg:shrink-0">
      <ul className="flex gap-6 overflow-x-auto pb-2 lg:flex-col lg:gap-5 lg:overflow-visible lg:pb-0">
        {groups.map((group) => (
          <li key={group.label} className="lg:min-w-0">
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-400">
              {group.label}
            </p>
            <ul className="flex gap-1 lg:flex-col lg:gap-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <AdminNavLink item={item} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** One link in the administrator's navigation. */
function AdminNavLink({ item }: { item: AdminNavItem }) {
  return (
    <Link
      href={item.href}
      className={cn(
        'inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-semibold text-ink-600',
        'transition-colors hover:bg-ink-100/70 hover:text-ink-900',
      )}
    >
      <item.icon className="size-4 shrink-0" aria-hidden />
      {item.label}
    </Link>
  );
}
