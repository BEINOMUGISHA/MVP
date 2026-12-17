import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/react';
import ReactDOM from 'react-dom';

import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { PageTransition } from '@/components/motion';
import { PwaManager } from '@/components/pwa/pwa-manager';
import { ToastProvider } from '@/components/ui/toast';
import { ConvexClientProvider } from '@/providers/convex-provider';
import { LocaleProvider } from '@/providers/locale-provider';

import './globals.css';

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');

/*
 * The two variable fonts the interface is built from. They are preloaded
 * so the first heading is painted in the right typeface rather than
 * swapping into it a moment later.
 */
ReactDOM.preload('/fonts/Manrope-Variable.woff2', {
  as: 'font',
  type: 'font/woff2',
  crossOrigin: 'anonymous',
});
ReactDOM.preload('/fonts/Inter-Variable.woff2', {
  as: 'font',
  type: 'font/woff2',
  crossOrigin: 'anonymous',
});

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "WEB INFO-NET — Find a place you'll love in Uganda",
    template: '%s | WEB INFO-NET',
  },
  description:
    'Browse property for rent and sale in Kampala, Wakiso and 30+ districts. Free to search, no account needed. Verified agencies, real photographs and free viewing passes.',
  applicationName: 'WEB INFO-NET',
  keywords: [
    'property Uganda',
    'rent Kampala',
    'real estate Uganda',
    'property management',
    'houses for rent',
    'land for sale Uganda',
    'apartments Kampala',
    'commercial property Uganda',
    'viewing pass',
  ],
  authors: [{ name: 'WEB INFO-NET' }],
  creator: 'WEB INFO-NET',
  manifest: '/manifest.webmanifest',
  alternates: {
    canonical: '/',
  },
  /**
   * The icons the operating system uses when the site is installed.
   *
   * The Android launcher crops the icon to its own shape, so the maskable
   * icon is the one it is given; iOS ignores that distinction and uses the
   * touch icon.
   */
  icons: {
    icon: [
      { url: '/icons/favicon.ico', sizes: '32x32', type: 'image/x-icon' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  /**
   * The installed app runs without the browser's chrome.
   *
   * `black-translucent` lets the platform's own dark green run under the
   * status bar, which is what makes an installed copy look like an app rather
   * than a web page in a box.
   */
  appleWebApp: {
    capable: true,
    title: 'WEB INFO-NET',
    statusBarStyle: 'black-translucent',
  },
  openGraph: {
    type: 'website',
    siteName: 'WEB INFO-NET',
    locale: 'en_UG',
    url: APP_URL,
    title: "WEB INFO-NET — Find a place you'll love in Uganda",
    description:
      'Property for rent and sale across Uganda. Free to search, no account needed, verified agencies.',
    images: [
      { url: '/images/hero/hero-01.webp', width: 2000, height: 1250, alt: 'Property in Uganda' },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: "WEB INFO-NET — Find a place you'll love in Uganda",
    description:
      'Property for rent and sale across Uganda. Free to search, no account needed, verified agencies.',
    images: ['/images/hero/hero-01.webp'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: '#123B31',
  width: 'device-width',
  initialScale: 1,
  // The installed app draws under the notch, so the page has to be allowed to
  // fill the whole screen and pad itself where it needs to.
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-UG" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans">
        {/*
          Without scripting the reveal animations never run, so every
          revealed element is forced visible. The content is never held
          hostage by an effect that cannot happen.
        */}
        <noscript>
          <style>{'.reveal{opacity:1!important;transform:none!important}'}</style>
        </noscript>
        <a
          href="#main-content"
          onClick={(event) => {
            event.preventDefault();
            window.history.replaceState(null, '', '#main-content');
            document.getElementById('main-content')?.focus();
          }}
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-emerald-950 focus:shadow-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/40"
        >
          Skip to main content
        </a>
        <LocaleProvider>
          <ConvexClientProvider>
            <ToastProvider>
              {/*
              The service worker and the install prompt. They sit at the very
              top of the tree because the offline notice has to be able to
              cover the page without being clipped by anything.
            */}
              <PwaManager />
              <div className="flex min-h-screen flex-col">
                <SiteHeader />
                <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
                  <PageTransition>{children}</PageTransition>
                </main>
                <SiteFooter />
              </div>
              {/*
              The analytics. It reports the page views and the web vitals —
              how fast the site loads for the people actually using it — and
              nothing about who they are.

              Vercel serves the script at /_vercel/insights/script.js only
              when Web Analytics is switched on for the project. With it off,
              the browser asks for a script that is not there and is answered
              with a 404, so the switch belongs to the project rather than to
              this file — see the project's Settings, then Analytics.
            */}
              <Analytics />
            </ToastProvider>
          </ConvexClientProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
