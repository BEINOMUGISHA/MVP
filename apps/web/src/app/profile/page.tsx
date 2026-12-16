import { UserRound } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { getCurrentUser } from '@/lib/auth/session';
import { NotificationPreferences } from '@/components/profile/notification-preferences';

export const metadata: Metadata = {
  title: 'My profile — WEB INFO-NET',
};

export default async function ProfilePage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AppShell title="My profile">
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={UserRound}
              title="Sign in to manage your profile"
              description="Your profile, saved properties, viewings and payment records belong to your account."
              action={{ label: 'Sign in', href: '/login' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell title="My profile" subtitle={user.fullName}>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardContent className="flex flex-col gap-4 py-5">
            <span className="flex size-14 items-center justify-center rounded-full bg-emerald-900 text-lg font-bold text-white">
              {user.fullName.charAt(0).toUpperCase()}
            </span>
            <div>
              <p className="font-display text-h5 font-bold text-ink-900">{user.fullName}</p>
              <p className="mt-1 text-[13px] text-ink-500">{user.email}</p>
              {user.phone ? <p className="text-[13px] text-ink-500">{user.phone}</p> : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid gap-3 py-5 sm:grid-cols-2">
            {[
              { label: 'Saved properties', href: '/saved' },
              { label: 'Property comparisons', href: '/compare' },
              { label: 'Viewing requests', href: '/viewings' },
              { label: 'Payments and receipts', href: '/deals' },
              { label: 'Wallet', href: '/wallet' },
              { label: 'Messages and notifications', href: '/notifications' },
            ].map(({ label, href }) => (
              <Link
                key={href}
                href={href}
                className="rounded-xl border border-ink-200 px-4 py-3 text-[13px] font-semibold text-ink-700 hover:border-emerald-300 hover:bg-emerald-50"
              >
                {label}
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 py-5">
            <p className="font-display text-h6 font-bold text-ink-900">Notification preferences</p>
            <NotificationPreferences />
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
