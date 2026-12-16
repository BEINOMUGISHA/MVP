'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import type { Permission } from '@webinfo-net/business-logic';

import { DASHBOARD_NAV, visibleDashboardNav } from '@/components/layout/nav-config';
import { cn } from '@/lib/utils';

/** Mobile access to the same permission-filtered destinations as the desktop sidebar. */
export function MobileDashboardNav({ permissions }: { permissions?: readonly Permission[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const groups = permissions ? visibleDashboardNav(permissions) : DASHBOARD_NAV;

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-dashboard-navigation"
        aria-label={open ? 'Close dashboard navigation' : 'Open dashboard navigation'}
        onClick={() => setOpen((value) => !value)}
        className="fixed bottom-4 right-4 z-[60] flex size-14 items-center justify-center rounded-full bg-emerald-900 text-white shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        {open ? <X aria-hidden /> : <Menu aria-hidden />}
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 bg-black/40">
          <button
            type="button"
            aria-label="Close dashboard navigation"
            onClick={() => setOpen(false)}
            className="absolute inset-0 size-full cursor-default"
          />
          <nav
            id="mobile-dashboard-navigation"
            aria-label="Dashboard"
            className="absolute inset-y-0 right-0 w-[min(88vw,24rem)] overflow-y-auto bg-white px-5 pb-24 pt-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink-900">Dashboard</h2>
              <button
                type="button"
                aria-label="Close dashboard navigation"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-ink-600 hover:bg-ink-100"
              >
                <X size={20} aria-hidden />
              </button>
            </div>
            {groups.map((group) => (
              <section key={group.section} className="mb-6">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-500">
                  {group.section}
                </h3>
                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const active =
                      pathname === item.href ||
                      (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium',
                            active
                              ? 'bg-emerald-50 text-emerald-900'
                              : 'text-ink-700 hover:bg-ink-50',
                          )}
                        >
                          <item.icon className="size-4 shrink-0" aria-hidden />
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </nav>
        </div>
      ) : null}
    </div>
  );
}
