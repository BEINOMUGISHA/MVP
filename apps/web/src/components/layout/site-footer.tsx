'use client';

import { Mail, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Logo } from '@/components/brand/logo';
import { useLocale } from '@/providers/locale-provider';

/**
 * Site footer — the public marketing footer.
 *
 * Hidden inside the agency workspace, which has its own focused layout.
 *
 * Every link here points at a page that exists. A footer is where a visitor
 * goes looking for something that was not in the header, so a dead end here
 * costs more than anywhere else on the site.
 */
export function SiteFooter() {
  const pathname = usePathname();
  const { t } = useLocale();

  if (pathname.startsWith('/dashboard')) {
    return null;
  }

  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-ink-200 bg-white">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <Logo size="sm" showDescriptor />
          <p className="mt-4 text-[13px] leading-relaxed text-ink-500">
            Uganda&rsquo;s property marketplace. Browse listings, arrange a viewing and deal
            directly with verified agencies — Kampala, Wakiso and 30+ districts.
          </p>
          <p className="mt-4 flex items-center gap-2 text-[13px] text-ink-600">
            <Phone className="size-4 shrink-0 text-emerald-700" aria-hidden />
            <a href="tel:+256772184500" className="hover:text-emerald-700">
              +256 772 184 500
            </a>
          </p>
          <p className="mt-1.5 flex items-center gap-2 text-[13px] text-ink-600">
            <Mail className="size-4 shrink-0 text-emerald-700" aria-hidden />
            <a href="mailto:hello@webinfo-net.ug" className="hover:text-emerald-700">
              hello@webinfo-net.ug
            </a>
          </p>
          <p className="mt-1.5 flex items-start gap-2 text-[13px] text-ink-600">
            <MapPin className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
            Plot 14, Ntinda Shopping Complex, Kampala, Uganda
          </p>

          <div className="mt-5 flex flex-wrap gap-2 text-[12px] font-semibold text-ink-600">
            <a
              href="https://wa.me/256772184500"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-ink-200 px-3 py-1 hover:border-emerald-400 hover:text-emerald-800"
            >
              WhatsApp
            </a>
            <a
              href="https://facebook.com"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-ink-200 px-3 py-1 hover:border-emerald-400 hover:text-emerald-800"
            >
              Facebook
            </a>
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-ink-200 px-3 py-1 hover:border-emerald-400 hover:text-emerald-800"
            >
              Instagram
            </a>
            <a
              href="https://tiktok.com"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-ink-200 px-3 py-1 hover:border-emerald-400 hover:text-emerald-800"
            >
              TikTok
            </a>
            <a
              href="https://x.com"
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-ink-200 px-3 py-1 hover:border-emerald-400 hover:text-emerald-800"
            >
              X
            </a>
          </div>
        </div>

        <nav aria-label="Buy and rent">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
            {t('marketplace')}
          </p>
          <ul className="mt-4 flex flex-col gap-2.5 text-[13px] text-ink-600">
            <li>
              <Link href="/listings?transactionType=sale" className="hover:text-emerald-700">
                {t('propertyForSale')}
              </Link>
            </li>
            <li>
              <Link href="/listings?transactionType=rent" className="hover:text-emerald-700">
                {t('propertyForRent')}
              </Link>
            </li>
            <li>
              <Link href="/listings?propertyType=land" className="hover:text-emerald-700">
                {t('landAndPlots')}
              </Link>
            </li>
            <li>
              <Link
                href="/listings?propertyType=commercial-shop"
                className="hover:text-emerald-700"
              >
                {t('commercial')}
              </Link>
            </li>
            <li>
              <Link
                href="/listings?propertyType=serviced-apartment"
                className="hover:text-emerald-700"
              >
                {t('servicedApartments')}
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Agencies">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
            {t('agencies')}
          </p>
          <ul className="mt-4 flex flex-col gap-2.5 text-[13px] text-ink-600">
            <li>
              <Link href="/agencies" className="hover:text-emerald-700">
                {t('agencyDirectory')}
              </Link>
            </li>
            <li>
              <Link href="/agencies?verified=true" className="hover:text-emerald-700">
                {t('verifiedAgencies')}
              </Link>
            </li>
            <li>
              <Link href="/register?intent=agency" className="hover:text-emerald-700">
                {t('listProperty')}
              </Link>
            </li>
            <li>
              <Link href="/viewing-pass" className="hover:text-emerald-700">
                {t('viewingPasses')}
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Support">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
            {t('support')}
          </p>
          <ul className="mt-4 flex flex-col gap-2.5 text-[13px] text-ink-600">
            <li>
              <Link href="/about" className="hover:text-emerald-700">
                {t('about')}
              </Link>
            </li>
            <li>
              <Link href="/contact" className="hover:text-emerald-700">
                {t('contactUs')}
              </Link>
            </li>
            <li>
              <Link href="/support" className="hover:text-emerald-700">
                {t('customerSupport')}
              </Link>
            </li>
            <li>
              <Link href="/login" className="hover:text-emerald-700">
                {t('signIn')}
              </Link>
            </li>
            <li>
              <Link href="/register" className="hover:text-emerald-700">
                {t('createAccount')}
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-ink-100">
        <div className="container-page flex flex-col gap-3 py-6 text-[13px] text-ink-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} WEB INFO-NET. Kampala, Uganda. All rights reserved.</p>
          <p className="text-[12px]">
            Prices shown in Ugandan shillings (UGX). Listings are published by their agency.
          </p>
        </div>
      </div>
    </footer>
  );
}
