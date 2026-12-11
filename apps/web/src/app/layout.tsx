import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/react';
import ReactDOM from 'react-dom';

import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { PageTransition } from '@/components/motion';
import { ToastProvider } from '@/components/ui/toast';
import { ConvexClientProvider } from '@/providers/convex-provider';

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
  alternates: {
    canonical: '/',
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
        <ConvexClientProvider>
          <ToastProvider>
            <div className="flex min-h-screen flex-col">
              <SiteHeader />
              <PageTransition>{children}</PageTransition>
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
      </body>
    </html>
  );
}
