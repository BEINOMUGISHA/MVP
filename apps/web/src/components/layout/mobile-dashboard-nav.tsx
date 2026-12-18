'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import type { Permission } from '@webinfo-net/business-logic';

import { DASHBOARD_NAV, visibleDashboardNav } from '@/components/layout/nav-config';
import { cn } from '@/lib/utils';

/** Mobile access to the same permission-filtered destinations as the desktop sidebar. */
export function MobileDashboardNav({ permissions }: { permissions?: readonly Permission[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const groups = permissions ? visibleDashboardNav(permissions) : DASHBOARD_NAV;
  const matchingHrefs = groups
    .flatMap((group) => group.items.map((item) => item.href))
    .filter(
      (href) => pathname === href || (href !== '/dashboard' && pathname.startsWith(`${href}/`)),
    );
  const currentHref = matchingHrefs.sort((a, b) => b.length - a.length)[0];

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => closeRef.current?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="lg:hidden">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-dashboard-navigation"
        aria-label={open ? 'Close dashboard navigation' : 'Open dashboard navigation'}
        onClick={() => setOpen((value) => !value)}
        className="fixed bottom-4 right-4 z-[60] flex size-14 items-center justify-center rounded-full bg-emerald-900 text-white shadow-lg transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 motion-reduce:transition-none"
      >
        {open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
      </button>
      <div
        aria-hidden={!open}
        inert={!open}
        className={cn(
          'fixed inset-0 z-50 transition-opacity duration-200 motion-reduce:transition-none',
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
        )}
      >
        <button
          type="button"
          aria-label="Close dashboard navigation"
          tabIndex={-1}
          onClick={() => setOpen(false)}
          className="absolute inset-0 size-full cursor-default bg-black/40"
        />
        <nav
          id="mobile-dashboard-navigation"
          aria-label="Dashboard"
          aria-modal={open || undefined}
          role={open ? 'dialog' : undefined}
          className={cn(
            'absolute inset-y-0 right-0 w-[min(88vw,24rem)] overflow-y-auto bg-white px-5 pb-24 pt-6 shadow-2xl',
            'transition-transform duration-300 ease-standard motion-reduce:transition-none',
            open ? 'translate-x-0' : 'translate-x-full',
          )}
        >
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-ink-900">Dashboard</h2>
            <button
              ref={closeRef}
              type="button"
              aria-label="Close dashboard navigation"
              onClick={close}
              className="rounded-lg p-2 text-ink-600 transition-colors hover:bg-ink-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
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
                  const active = item.href === currentHref;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                          'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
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
    </div>
  );
}
