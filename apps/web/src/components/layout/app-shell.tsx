import { Bell } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import type { Permission } from '@webinfo-net/business-logic';

import { Logo } from '@/components/brand/logo';
import { AccountMenu } from '@/components/layout/account-menu';
import { SidebarLinks } from '@/components/layout/sidebar-links';
import { MobileDashboardNav } from '@/components/layout/mobile-dashboard-nav';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { getCurrentUser } from '@/lib/auth/session';
import { cn } from '@/lib/utils';

/**
 * The signed-in shell — the sidebar, the top bar and the mobile tab bar.
 *
 * This is a server component, and it is deliberately not marked
 * `'use client'`. Nothing in it is interactive: it renders links and reads
 * the navigation configuration. Marking it as a client component sent the
 * whole shell — the sidebar, the navigation, the header — to the browser as
 * JavaScript on every dashboard page, where it was rendered on the server
 * anyway.
 *
 * The controls that do need the browser are passed in as `actions`, and they
 * are client components in their own right.
 */

/**
 * Sidebar — the dashboard's primary navigation.
 *
 * Dark emerald on desktop: an agency workspace should feel like a back
 * office, and it visually separates the signed-in product from the public
 * marketplace.
 */
export function Sidebar({
  className,
  userName,
  userAvatarUrl,
  agencyName,
  permissions,
}: {
  className?: string;
  userName?: string;
  userAvatarUrl?: string;
  agencyName?: string;
  /**
   * What the signed-in person may do.
   *
   * An omitted permission list fails closed: server pages that have not
   * resolved an agency context must not reveal another role's navigation.
   */
  permissions?: readonly Permission[];
}) {
  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-40 hidden w-[17rem] flex-col bg-emerald-950 lg:flex',
        className,
      )}
    >
      <div className="flex h-[4.5rem] items-center border-b border-white/10 px-5">
        <Link
          href="/dashboard"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-gold-500/40"
        >
          <Logo tone="inverse" size="sm" />
        </Link>
      </div>

      <SidebarLinks permissions={permissions} />

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
          <Avatar name={userName || 'Your account'} src={userAvatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-white">
              {userName || 'Your account'}
            </p>
            <p className="truncate text-[11px] text-white/50">
              {agencyName || 'Agency workspace'}
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}

/**
 * Top bar — context for the current screen.
 *
 * Holds the page title, a search field, notifications and the account
 * menu. On phones it collapses to the title and the two icon actions.
 */
export function TopBar({
  title,
  subtitle,
  actions,
  userName,
  userAvatarUrl,
  permissions,
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  /** The signed-in person's name, shown on the account button. */
  userName?: string;
  userAvatarUrl?: string;
  permissions?: readonly Permission[];
  className?: string;
}) {
  return (
    <header
      className={cn(
        'sticky top-0 z-30 border-b border-ink-200/70 bg-surface-canvas/85 backdrop-blur-md',
        className,
      )}
    >
      <div className="flex h-[4.5rem] items-center gap-4 px-4 sm:px-6 lg:px-8">
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-h4 font-bold text-ink-900">{title}</h1>
          {subtitle ? (
            <p className="hidden truncate text-[13px] text-ink-500 sm:block">{subtitle}</p>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {actions}
          {/*
            The agency's live activity. It used to be a bell carrying a made-up
            "3 unread" that opened nothing; it is now the enquiries list, and
            it says what it is.
          */}
          {permissions?.includes('inquiry:respond') ? (
            <Link
              href="/dashboard/enquiries"
              aria-label="Enquiries"
              className={cn(
                'flex size-10 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600',
                'transition-colors hover:bg-ink-50 hover:text-ink-900',
                'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
              )}
            >
              <Bell className="size-[18px]" aria-hidden />
            </Link>
          ) : null}
          {userName ? <AccountMenu userName={userName} avatarUrl={userAvatarUrl} /> : null}
        </div>
      </div>
    </header>
  );
}

/**
 * App shell — the signed-in workspace.
 *
 * A fixed sidebar on desktop, a sticky top bar, and a bottom tab bar on
 * phones so the four primary destinations stay one tap away.
 */
export async function AppShell({
  title,
  subtitle,
  actions,
  userName,
  userAvatarUrl,
  agencyName,
  permissions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  /** The signed-in person's name. */
  userName?: string;
  userAvatarUrl?: string;
  /** The agency they belong to. */
  agencyName?: string;
  /** What they may do, used to decide which links to show. */
  permissions?: readonly Permission[];
  children: React.ReactNode;
}) {
  const hasAgencyNavigation = Boolean(permissions?.length);
  const account = userName?.trim() ? null : await getCurrentUser();
  const displayName = userName?.trim() || account?.fullName.trim() || account?.email;
  const displayAvatarUrl = userAvatarUrl ?? account?.avatarUrl;

  return (
    <div className="min-h-screen bg-surface-canvas">
      {hasAgencyNavigation ? (
        <Sidebar
          userName={displayName}
          userAvatarUrl={displayAvatarUrl}
          agencyName={agencyName}
          permissions={permissions}
        />
      ) : null}
      <div className={cn(hasAgencyNavigation && 'lg:pl-[17rem]')}>
        <TopBar
          title={title}
          subtitle={subtitle}
          actions={actions}
          userName={displayName}
          userAvatarUrl={displayAvatarUrl}
          permissions={permissions}
        />
        <div className="px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-10">{children}</div>
      </div>
      {hasAgencyNavigation ? <MobileDashboardNav permissions={permissions} /> : null}
    </div>
  );
}

/**
 * Mobile tab bar — bottom navigation for phones.
 *
 * Fixed to the bottom with a blurred surface so content scrolls underneath
 * it without the bar hiding anything.
 */
/** Convenience export so pages can build a primary action without importing the UI kit. */
export const ShellActions = {
  Primary: ({ children }: { children: React.ReactNode }) => (
    <Button size="sm" variant="primary">
      {children}
    </Button>
  ),
};
