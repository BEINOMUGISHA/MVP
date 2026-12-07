import { Bell, Search } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import type { Permission } from '@webinfo-net/business-logic';

import { Logo } from '@/components/brand/logo';
import { DASHBOARD_NAV, MOBILE_TABS, visibleDashboardNav } from '@/components/layout/nav-config';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  userName = 'Innocent Beinomugisha',
  agencyName = 'Beinom Properties Ltd',
  permissions,
}: {
  className?: string;
  userName?: string;
  agencyName?: string;
  /**
   * What the signed-in person may do.
   *
   * When this is not given the whole navigation is shown, because a shell
   * that hid everything would be worse than one that showed a link that is
   * then refused.
   */
  permissions?: readonly Permission[];
}) {
  const groups = permissions ? visibleDashboardNav(permissions) : DASHBOARD_NAV;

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

      <nav aria-label="Dashboard" className="flex-1 overflow-y-auto px-3 py-5">
        {groups.map((group) => (
          <div key={group.section} className="mb-6 last:mb-0">
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-white/40">
              {group.section}
            </p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold',
                      'text-white/70 transition-colors hover:bg-white/10 hover:text-white',
                      'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-gold-500/40',
                    )}
                  >
                    <item.icon
                      className="size-[18px] shrink-0 text-white/50 transition-colors group-hover:text-gold-400"
                      aria-hidden
                    />
                    <span className="flex-1">{item.label}</span>
                    {item.count ? (
                      <Badge variant="gold" size="sm">
                        {item.count}
                      </Badge>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
          <Avatar name={userName} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-white">{userName}</p>
            <p className="truncate text-[11px] text-white/50">{agencyName}</p>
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
  userName = 'Innocent Beinomugisha',
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  /** The signed-in person's name, shown on the account button. */
  userName?: string;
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

        <div className="hidden max-w-xs flex-1 lg:block">
          <Input
            type="search"
            placeholder="Search properties, tenants…"
            aria-label="Search"
            prefix={<Search className="size-4" />}
            className="h-10"
          />
        </div>

        <div className="flex items-center gap-2">
          {actions}
          <button
            type="button"
            aria-label="Notifications, 3 unread"
            className={cn(
              'relative flex size-10 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600',
              'transition-colors hover:bg-ink-50 hover:text-ink-900',
              'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
            )}
          >
            <Bell className="size-[18px]" aria-hidden />
            <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-green-600 ring-2 ring-white" />
          </button>
          <button
            type="button"
            aria-label="Account menu"
            className="rounded-full focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
          >
            <Avatar name={userName} size="sm" verified />
          </button>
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
export function AppShell({
  title,
  subtitle,
  actions,
  userName,
  agencyName,
  permissions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  /** The signed-in person's name. */
  userName?: string;
  /** The agency they belong to. */
  agencyName?: string;
  /** What they may do, used to decide which links to show. */
  permissions?: readonly Permission[];
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-surface-canvas">
      <Sidebar userName={userName} agencyName={agencyName} permissions={permissions} />
      <div className="lg:pl-[17rem]">
        <TopBar title={title} subtitle={subtitle} actions={actions} userName={userName} />
        <main className="px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-10">{children}</main>
      </div>
      <MobileTabBar />
    </div>
  );
}

/**
 * Mobile tab bar — bottom navigation for phones.
 *
 * Fixed to the bottom with a blurred surface so content scrolls underneath
 * it without the bar hiding anything.
 */
export function MobileTabBar({ className }: { className?: string }) {
  const icons = {
    home: (
      <svg viewBox="0 0 24 24" fill="none" className="size-6" aria-hidden>
        <path
          d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1v-8.5Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    ),
    search: (
      <svg viewBox="0 0 24 24" fill="none" className="size-6" aria-hidden>
        <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
    dashboard: (
      <svg viewBox="0 0 24 24" fill="none" className="size-6" aria-hidden>
        <rect
          x="3.5"
          y="3.5"
          width="7"
          height="8"
          rx="1.8"
          stroke="currentColor"
          strokeWidth="1.7"
        />
        <rect
          x="13.5"
          y="3.5"
          width="7"
          height="5"
          rx="1.8"
          stroke="currentColor"
          strokeWidth="1.7"
        />
        <rect
          x="13.5"
          y="11.5"
          width="7"
          height="9"
          rx="1.8"
          stroke="currentColor"
          strokeWidth="1.7"
        />
        <rect
          x="3.5"
          y="14.5"
          width="7"
          height="6"
          rx="1.8"
          stroke="currentColor"
          strokeWidth="1.7"
        />
      </svg>
    ),
    agencies: (
      <svg viewBox="0 0 24 24" fill="none" className="size-6" aria-hidden>
        <path
          d="M3.5 20.5h17M5.5 20.5V8.5L12 4l6.5 4.5v12"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M10 20.5v-5h4v5" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      </svg>
    ),
  };

  return (
    <nav
      aria-label="Primary"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-ink-200 bg-white/95 backdrop-blur-md lg:hidden',
        className,
      )}
    >
      <ul className="grid grid-cols-4">
        {MOBILE_TABS.map((tab) => (
          <li key={tab.label}>
            <Link
              href={tab.href}
              className={cn(
                'flex flex-col items-center gap-1 px-2 py-2.5 text-[10px] font-semibold',
                'text-ink-500 transition-colors hover:text-emerald-800',
              )}
            >
              {icons[tab.icon]}
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Convenience export so pages can build a primary action without importing the UI kit. */
export const ShellActions = {
  Primary: ({ children }: { children: React.ReactNode }) => (
    <Button size="sm" variant="primary">
      {children}
    </Button>
  ),
};
