'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { DASHBOARD_NAV, visibleDashboardNav } from '@/components/layout/nav-config';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { Permission } from '@webinfo-net/business-logic';

/** Permission-filtered dashboard links with a clear current-page indicator. */
export function SidebarLinks({ permissions }: { permissions?: readonly Permission[] }) {
  const pathname = usePathname();
  const groups = permissions ? visibleDashboardNav(permissions) : DASHBOARD_NAV;
  const matchingHrefs = groups
    .flatMap((group) => group.items.map((item) => item.href))
    .filter(
      (href) => pathname === href || (href !== '/dashboard' && pathname.startsWith(`${href}/`)),
    );
  const currentHref = matchingHrefs.sort((a, b) => b.length - a.length)[0];

  return (
    <nav aria-label="Dashboard" className="flex-1 overflow-y-auto px-3 py-5">
      {groups.map((group) => (
        <div key={group.section} className="mb-6 last:mb-0">
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-white/40">
            {group.section}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = item.href === currentHref;

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold',
                      'transition-[background-color,color] duration-200 ease-standard',
                      'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-gold-500/40',
                      active
                        ? 'bg-white/12 text-white before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-gold-400'
                        : 'text-white/70 hover:bg-white/10 hover:text-white',
                    )}
                  >
                    <item.icon
                      className={cn(
                        'size-[18px] shrink-0 transition-colors',
                        active ? 'text-gold-400' : 'text-white/50 group-hover:text-gold-400',
                      )}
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
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
