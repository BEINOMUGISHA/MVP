import { Building2, Menu } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';

const NAVIGATION = [
  { label: 'Buy', href: '/listings?transactionType=sale' },
  { label: 'Rent', href: '/listings?transactionType=rent' },
  { label: 'Agencies', href: '/agencies' },
  { label: 'Manage', href: '/dashboard' },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Building2 className="h-6 w-6 text-primary" aria-hidden />
          <span className="tracking-tight">WEB INFO-NET</span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
          {NAVIGATION.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" className="hidden sm:inline-flex">
            Sign in
          </Button>
          <Button size="sm">Get started</Button>
          <Button variant="ghost" size="icon" className="md:hidden">
            <Menu className="h-5 w-5" aria-hidden />
            <span className="sr-only">Open menu</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
