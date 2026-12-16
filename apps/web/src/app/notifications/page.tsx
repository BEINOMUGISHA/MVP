import { Bell } from 'lucide-react';
import type { Metadata } from 'next';

import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { getCurrentUser } from '@/lib/auth/session';
import { getMyNotifications } from '@/lib/data/repository';
import { formatRelativeTime } from '@webinfo-net/shared';

export const metadata: Metadata = {
  title: 'Messages and notifications — WEB INFO-NET',
};

export default async function NotificationsPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AppShell title="Messages and notifications">
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={Bell}
              title="Sign in to see your messages"
              description="Notifications for viewings, payments, enquiries and account activity appear here."
              action={{ label: 'Sign in', href: '/login' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const notifications = await getMyNotifications();

  return (
    <AppShell title="Messages and notifications" subtitle={user.fullName}>
      {notifications.length === 0 ? (
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={Bell}
              title="No new notifications"
              description="Viewing updates, payment receipts and account activity will appear here."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {notifications.map((notification) => (
            <Card key={notification.id}>
              <CardContent className="py-4">
                <p className="font-semibold text-ink-900">{notification.title}</p>
                {notification.body ? (
                  <p className="mt-1 text-[13px] text-ink-600">{notification.body}</p>
                ) : null}
                <p className="mt-2 text-[12px] text-ink-400">
                  {formatRelativeTime(notification.createdAt)}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
