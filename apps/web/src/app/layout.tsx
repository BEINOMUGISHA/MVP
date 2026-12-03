import type { Metadata, Viewport } from 'next';

import { SiteHeader } from '@/components/layout/site-header';
import { ConvexClientProvider } from '@/providers/convex-provider';

import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'WEB INFO-NET — Property Agency & Management',
    template: '%s | WEB INFO-NET',
  },
  description:
    'Buy, rent and manage property in Uganda. WEB INFO-NET is the marketplace and property management platform for Kampala, Wakiso and beyond.',
  applicationName: 'WEB INFO-NET',
  keywords: [
    'property Uganda',
    'rent Kampala',
    'real estate Uganda',
    'property management',
    'houses for rent',
    'land for sale Uganda',
  ],
  openGraph: {
    type: 'website',
    siteName: 'WEB INFO-NET',
    title: 'WEB INFO-NET — Property Agency & Management',
    description: 'Buy, rent and manage property in Uganda with verified agencies and agents.',
    locale: 'en_UG',
  },
};

export const viewport: Viewport = {
  themeColor: '#0f766e',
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
          <div className="flex min-h-screen flex-col">
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <footer className="border-t bg-card">
              <div className="container-page py-8 text-sm text-muted-foreground">
                <p>
                  © {new Date().getFullYear()} WEB INFO-NET. Property agency and management for
                  Uganda.
                </p>
              </div>
            </footer>
          </div>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
