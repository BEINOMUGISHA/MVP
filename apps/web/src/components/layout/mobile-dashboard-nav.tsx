'use client';

import { MoreHorizontal, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import type { Permission } from '@webinfo-net/business-logic';

import { visibleDashboardNav } from '@/components/layout/nav-config';
import { cn } from '@/lib/utils';

/** A short, permission-filtered set of workspace destinations for the bottom bar. */
function primaryItems(permissions: readonly Permission[]) {
  const held = new Set(permissions);
  const groups = visibleDashboardNav(permissions);
  const allItems = groups.flatMap((group) => group.items);
  const byHref = new Map(allItems.map((item) => [item.href, item]));

  let preferred = ['/dashboard/properties', '/dashboard/enquiries', '/dashboard/viewings'];

  if (held.has('tenant:manage') && held.has('maintenance:manage') && !held.has('inquiry:respond')) {
    preferred = ['/dashboard/properties', '/dashboard/tenants', '/dashboard/maintenance'];
  } else if (held.has('team:manage')) {
    preferred = ['/dashboard/properties', '/dashboard/team', '/dashboard/leads'];
  } else if (held.has('report:read') && held.has('viewing:manage')) {
    preferred = ['/dashboard/properties', '/dashboard/leads', '/dashboard/viewings'];
  }

  const selected = [byHref.get('/dashboard'), ...preferred.map((href) => byHref.get(href))].filter(
    (item, index, items) =>
      item && items.findIndex((candidate) => candidate?.href === item.href) === index,
  );

  for (const item of allItems) {
    if (selected.length >= 4) break;
    if (!selected.some((current) => current?.href === item.href)) selected.push(item);
  }

  return selected.slice(0, 4).filter((item): item is (typeof allItems)[number] => Boolean(item));
}

/** A bottom navigation bar and full-page directory for the agency workspace. */
export function MobileDashboardNav({ permissions = [] }: { permissions?: readonly Permission[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const groups = visibleDashboardNav(permissions);
  const items = primaryItems(permissions);
  const matchingHrefs = groups
    .flatMap((group) => group.items.map((item) => item.href))
    .filter(
      (href) => pathname === href || (href !== '/dashboard' && pathname.startsWith(`${href}/`)),
    );
  const currentHref = matchingHrefs.sort((a, b) => b.length - a.length)[0];
  const moreIsActive = Boolean(currentHref && !items.some((item) => item.href === currentHref));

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
    <>
      <nav
        aria-label="Primary workspace navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-200/80 bg-white/95 px-2 pt-1.5 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgb(15_23_42/0.07)] backdrop-blur-xl lg:hidden"
      >
        <ul className="mx-auto flex max-w-xl items-stretch justify-around gap-1">
          {items.map((item) => {
            const active = item.href === currentHref;
            return (
              <li key={item.href} className="min-w-0 flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40',
                    active
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-ink-500 hover:bg-ink-50 hover:text-ink-900',
                  )}
                >
                  <item.icon className="size-[18px]" aria-hidden />
                  <span className="max-w-full truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
          <li className="min-w-0 flex-1">
            <button
              ref={triggerRef}
              type="button"
              aria-expanded={open}
              aria-controls="mobile-dashboard-navigation"
              aria-label={open ? 'Close workspace navigation' : 'More workspace pages'}
              onClick={() => setOpen((value) => !value)}
              className={cn(
                'flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40',
                open || moreIsActive
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'text-ink-500 hover:bg-ink-50 hover:text-ink-900',
              )}
            >
              {open ? (
                <X className="size-[18px]" aria-hidden />
              ) : (
                <MoreHorizontal className="size-[18px]" aria-hidden />
              )}
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      <div
        aria-hidden={!open}
        inert={!open}
        className={cn(
          'fixed inset-0 z-50 transition-opacity duration-200 motion-reduce:transition-none lg:hidden',
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
        )}
      >
        <button
          type="button"
          aria-label="Close workspace navigation"
          tabIndex={-1}
          onClick={() => setOpen(false)}
          className="absolute inset-0 size-full cursor-default bg-ink-950/45"
        />
        <nav
          id="mobile-dashboard-navigation"
          aria-label="All workspace pages"
          aria-modal={open || undefined}
          role={open ? 'dialog' : undefined}
          className={cn(
            'absolute inset-x-0 bottom-0 max-h-[82dvh] overflow-y-auto rounded-t-3xl bg-white px-5 pb-[max(env(safe-area-inset-bottom),1rem)] pt-5 shadow-2xl',
            'transition-transform duration-300 ease-standard motion-reduce:transition-none',
            open ? 'translate-y-0' : 'translate-y-full',
          )}
        >
          <div className="mb-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-700">
                Workspace
              </p>
              <h2 className="mt-1 font-display text-lg font-bold text-ink-900">All pages</h2>
            </div>
            <button
              ref={closeRef}
              type="button"
              aria-label="Close workspace navigation"
              onClick={close}
              className="rounded-lg p-2 text-ink-600 transition-colors hover:bg-ink-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40"
            >
              <X size={20} aria-hidden />
            </button>
          </div>
          {groups.map((group) => (
            <section key={group.section} className="mb-6 last:mb-0">
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-ink-500">
                {group.section}
              </h3>
              <ul className="grid grid-cols-2 gap-2">
                {group.items.map((item) => {
                  const active = item.href === currentHref;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex min-h-12 items-center gap-2 rounded-xl px-3 text-[13px] font-medium transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40',
                          active
                            ? 'bg-emerald-50 text-emerald-900'
                            : 'bg-ink-50 text-ink-700 hover:bg-ink-100',
                        )}
                      >
                        <item.icon className="size-4 shrink-0" aria-hidden />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
      </div>
    </>
  );
}
