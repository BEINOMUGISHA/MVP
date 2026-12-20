'use client';

import { ArrowLeft, Download, LifeBuoy, Menu, Phone, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';

import { Logo } from '@/components/brand/logo';
import { PRIMARY_NAV, SECONDARY_NAV } from '@/components/layout/nav-config';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { READY_APP_LOCALES } from '@webinfo-net/shared';
import type { AppLocale } from '@webinfo-net/shared';
import { useLocale } from '@/providers/locale-provider';
import { cn } from '@/lib/utils';

const DEDICATED_APP_SHELL_PREFIXES = ['/dashboard', '/admin', '/deals'];
const COMPACT_HEADER_PREFIXES = [
  '/account',
  '/tenant',
  '/landlord',
  '/notifications',
  '/profile',
  '/viewings',
  '/wallet',
  '/passes',
  '/viewing-pass',
  '/messages',
  '/payment',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
];

function matchesRoute(pathname: string, prefixes: readonly string[]) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * Site header — the public, marketing shell.
 *
 * The header is deliberately light: a translucent emerald-tinted surface,
 * a hairline border, and generous horizontal padding. The wordmark carries
 * the brand, so nothing else competes with it.
 *
 * On phones the navigation collapses into a slide-over panel that slides
 * from the right, which is the expected gesture for the region.
 *
 * Marketplace links stay on public browsing pages. Account and transaction
 * screens use a small utility header, while the agency and admin workspaces
 * bring their own navigation.
 */
export function SiteHeader() {
  const { locale, setLocale, t } = useLocale();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [menuPath, setMenuPath] = React.useState(pathname);
  const menuButtonRef = React.useRef<HTMLButtonElement>(null);
  const menuPanelRef = React.useRef<HTMLDivElement>(null);

  // A route change closes the panel, including a back-navigation.
  //
  // This is the documented way to reset state when a value it depends on
  // changes: adjust the state during render rather than in an effect, so
  // React re-renders once instead of committing twice.
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }

  React.useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFrame = window.requestAnimationFrame(() => {
      menuPanelRef.current?.querySelector<HTMLElement>('[data-menu-first]')?.focus();
    });
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previous;
    };
  }, [menuOpen]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setMenuOpen(false);
      menuButtonRef.current?.focus();
      return;
    }

    if (event.key !== 'Tab' || !menuPanelRef.current) return;

    const focusable = menuPanelRef.current.querySelectorAll<HTMLElement>(
      'a[href], button:not(:disabled)',
    );
    const first = focusable.item(0);
    const last = focusable.item(focusable.length - 1);

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const closeMenu = () => {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  };

  if (matchesRoute(pathname, DEDICATED_APP_SHELL_PREFIXES)) {
    return null;
  }

  const isBookingFlow = /^\/listings\/[^/]+\/book(?:\/|$)/.test(pathname);
  if (matchesRoute(pathname, COMPACT_HEADER_PREFIXES) || isBookingFlow) {
    return (
      <header className="sticky top-0 z-40 border-b border-ink-200/70 bg-surface-canvas/95 backdrop-blur-md">
        <div className="container-page flex h-[4rem] items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="WEB INFO-NET home"
            className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
          >
            <Logo size="sm" />
          </Link>
          <nav aria-label="Account links" className="flex items-center gap-1 sm:gap-2">
            <Link
              href="/listings"
              className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ink-600 transition-colors hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30 sm:px-3 sm:text-[13px]"
            >
              <ArrowLeft className="size-4" aria-hidden />
              <span>Browse properties</span>
            </Link>
            <Link
              href="/support"
              className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ink-600 transition-colors hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30 sm:px-3 sm:text-[13px]"
            >
              <LifeBuoy className="size-4" aria-hidden />
              <span>{t('support')}</span>
            </Link>
          </nav>
        </div>
      </header>
    );
  }

  /** Is this the page the visitor is on? */
  const isCurrent = (href: string) => {
    const [path, query] = href.split('?');
    if (path !== pathname) return false;
    // A filtered link is only "current" when the filter matches.
    if (!query) return pathname === path;
    return false;
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-ink-200/70 bg-surface-canvas/85 backdrop-blur-md">
        <div className="container-page flex h-[4.5rem] items-center justify-between gap-4">
          <Link
            href="/"
            aria-label="WEB INFO-NET home"
            className="rounded-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
          >
            <Logo size="sm" />
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-1 min-[1440px]:flex">
            {PRIMARY_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isCurrent(item.href) ? 'page' : undefined}
                className={cn(
                  'rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors',
                  'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
                  isCurrent(item.href)
                    ? 'bg-emerald-50 text-emerald-900'
                    : 'text-ink-600 hover:bg-emerald-50 hover:text-emerald-900',
                )}
              >
                {item.labelKey ? t(item.labelKey) : item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="site-language">
              {t('language')}
            </label>
            <select
              id="site-language"
              value={locale}
              onChange={(event) => setLocale(event.target.value as AppLocale)}
              aria-label={t('language')}
              className="h-9 max-w-48 rounded-lg border border-ink-200 bg-white px-2 text-xs font-semibold text-ink-700"
            >
              {READY_APP_LOCALES.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
            <Link
              href="/support"
              className="hidden items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-semibold text-ink-600 transition-colors hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30 md:inline-flex"
            >
              <LifeBuoy className="size-4" aria-hidden />
              {t('support')}
            </Link>

            <Button variant="ghost" size="sm" className="hidden sm:inline-flex" asChild>
              <Link href="/login">{t('signIn')}</Link>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="hidden 2xl:inline-flex"
              onClick={() => window.dispatchEvent(new Event('webinfo:request-install'))}
            >
              <Download aria-hidden />
              Install app
            </Button>

            <Button variant="primary" size="sm" className="hidden sm:inline-flex" asChild>
              <Link href="/register?intent=agency">{t('listProperty')}</Link>
            </Button>

            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={t('openMenu')}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              className={cn(
                'flex size-10 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-700',
                'transition-colors hover:bg-ink-50 min-[1440px]:hidden',
                'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30',
              )}
            >
              <Menu className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      </header>

      {/* Slide-over navigation for phones and tablets. */}
      <div
        className={cn(
          'fixed inset-0 z-50 min-[1440px]:hidden',
          menuOpen ? 'pointer-events-auto' : 'pointer-events-none',
        )}
        aria-hidden={!menuOpen}
        inert={!menuOpen}
      >
        <button
          type="button"
          tabIndex={-1}
          aria-label={t('closeMenu')}
          onClick={closeMenu}
          className={cn(
            'absolute inset-0 bg-emerald-950/45 backdrop-blur-[2px] transition-opacity duration-200',
            menuOpen ? 'opacity-100' : 'opacity-0',
            'motion-reduce:transition-none',
          )}
        />
        <div
          ref={menuPanelRef}
          role="dialog"
          aria-label={t('siteNavigation')}
          aria-modal={menuOpen || undefined}
          onKeyDown={handleMenuKeyDown}
          className={cn(
            'absolute right-0 top-0 flex h-full w-[86%] max-w-sm flex-col bg-white shadow-xl',
            'transition-transform duration-300 ease-standard motion-reduce:transition-none',
            menuOpen ? 'translate-x-0' : 'translate-x-full',
          )}
        >
          <div className="flex h-[4.5rem] items-center justify-between border-b border-ink-100 px-5">
            <Logo size="sm" />
            <button
              type="button"
              onClick={closeMenu}
              aria-label={t('closeMenu')}
              data-menu-first
              className="flex size-9 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-800 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>

          <nav aria-label="Mobile" className="flex flex-1 flex-col gap-1 overflow-y-auto p-4">
            {PRIMARY_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                aria-current={isCurrent(item.href) ? 'page' : undefined}
                className="rounded-lg px-3.5 py-3 text-[15px] font-semibold text-ink-700 transition-colors hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
              >
                {item.labelKey ? t(item.labelKey) : item.label}
              </Link>
            ))}

            <Separator className="my-3" />

            {SECONDARY_NAV.filter((item) => item.href !== '/about').map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3.5 py-3 text-[15px] font-semibold text-ink-600 transition-colors hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
              >
                {item.labelKey ? t(item.labelKey) : item.label}
              </Link>
            ))}

            <Separator className="my-3" />

            <Link
              href="/login"
              onClick={() => setMenuOpen(false)}
              className="rounded-lg px-3.5 py-3 text-[15px] font-semibold text-ink-700 transition-colors hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
            >
              {t('signIn')}
            </Link>
          </nav>

          <div className="space-y-3 border-t border-ink-100 p-4">
            <Button
              variant="ghost"
              size="lg"
              className="w-full"
              onClick={() => {
                setMenuOpen(false);
                window.dispatchEvent(new Event('webinfo:request-install'));
              }}
            >
              <Download aria-hidden />
              Install app
            </Button>
            <Button variant="primary" size="lg" className="w-full" asChild>
              <Link href="/register">{t('createAccount')}</Link>
            </Button>
            <Button variant="outline" size="lg" className="w-full" asChild>
              <Link href="/register?intent=agency">{t('listProperty')}</Link>
            </Button>
            <p className="flex items-center justify-center gap-1.5 pt-1 text-[12px] text-ink-500">
              <Phone className="size-3.5" aria-hidden />
              +256 772 184 500
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
