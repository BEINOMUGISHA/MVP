import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/react';

import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { ToastProvider } from '@/components/ui/toast';
import { ConvexClientProvider } from '@/providers/convex-provider';

import './globals.css';

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');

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
        <ConvexClientProvider>
          <ToastProvider>
            <div className="flex min-h-screen flex-col">
              <SiteHeader />
              <main className="flex-1">{children}</main>
              <SiteFooter />
            </div>
            {/*
              The analytics. It reports the page views and the web vitals —
              how fast the site loads for the people actually using it — and
              nothing about who they are. The component keeps itself out of
              the way when there is no analytics account configured.
            */}
            <Analytics />
          </ToastProvider>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
