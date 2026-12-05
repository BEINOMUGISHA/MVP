import { CalendarPlus, TicketCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { ViewingCard } from '@/components/viewings/viewing-card';
import { getCurrentUser } from '@/lib/auth/session';
import { getPassWallet, getViewingHistory } from '@/lib/data/repository';
import type { ViewingSummary } from '@/lib/data/types';

export const metadata: Metadata = {
  title: 'My viewings — WEB INFO-NET',
  description:
    'The viewings you have booked: what is coming, what you have already seen, and the agent you are meeting.',
};

/**
 * Load the viewing history, without letting a failure escape into the render.
 *
 * The history is split into what is coming and what has already been while
 * it is being loaded, so that the clock is read once and not during the
 * render.
 */
async function loadViewings(): Promise<
  { ok: true; upcoming: ViewingSummary[]; past: ViewingSummary[] } | { ok: false }
> {
  try {
    const viewings = await getViewingHistory();
    const now = Date.now();

    const ended = ['cancelled', 'no-show'];

    return {
      ok: true,
      upcoming: viewings.filter(
        (viewing) => viewing.scheduledFor >= now && !ended.includes(viewing.status),
      ),
      past: viewings.filter(
        (viewing) => viewing.scheduledFor < now || ended.includes(viewing.status),
      ),
    };
  } catch {
    return { ok: false };
  }
}

/**
 * A customer's viewings.
 *
 * The page is split into what is coming and what has already been, because
 * those are two different questions: one is about the future, the other is
 * about the record.
 */
export default async function ViewingsPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AppShell title="My viewings" subtitle="Your bookings and your viewing history">
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={CalendarPlus}
              title="Sign in to see your viewings"
              description="Your viewings live in your account, so you can see what is coming, move a booking and leave feedback after a viewing."
              action={{ label: 'Sign in', href: '/sign-in' }}
              secondaryAction={{ label: 'Browse viewing passes', href: '/passes' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const result = await loadViewings();

  if (!result.ok) {
    return (
      <AppShell title="My viewings" subtitle={user.fullName}>
        <Card>
          <CardContent className="py-4">
            <ErrorState
              layout="page"
              title="We could not load your viewings"
              description="Check your connection and try again. Nothing has been changed."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const { upcoming, past } = result;

  const wallet = await getPassWallet();
  const availableCredits = wallet?.availableCredits ?? 0;

  return (
    <AppShell
      title="My viewings"
      subtitle={`${user.fullName} · ${upcoming.length} coming up`}
      actions={
        <Button size="sm" variant="action" asChild className="hidden sm:inline-flex">
          <Link href="/viewings/book">
            <CalendarPlus aria-hidden />
            Book a viewing
          </Link>
        </Button>
      }
    >
      <div className="flex flex-col gap-8">
        {upcoming.length === 0 && past.length === 0 ? (
          <Card>
            <CardContent className="py-4">
              <EmptyState
                layout="page"
                icon={TicketCheck}
                title="No viewings yet"
                description="Buy a viewing pass, then pick the properties you want to see and choose a time that suits you."
                action={{ label: 'Browse viewing passes', href: '/passes' }}
                secondaryAction={{ label: 'Book a viewing', href: '/viewings/book' }}
              />
            </CardContent>
          </Card>
        ) : null}

        {upcoming.length > 0 ? (
          <section aria-labelledby="upcoming" className="flex flex-col gap-4">
            <div>
              <h2 id="upcoming" className="font-display text-h5 font-bold text-ink-900">
                Coming up
              </h2>
              <p className="text-[13px] text-ink-500">
                {availableCredits} credit{availableCredits === 1 ? '' : 's'} still available.
              </p>
            </div>

            <ul className="grid gap-3 sm:grid-cols-2">
              {upcoming.map((viewing) => (
                <li key={viewing.id}>
                  <ViewingCard viewing={viewing} href={`/viewings/${viewing.id}`} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {past.length > 0 ? (
          <section aria-labelledby="history" className="flex flex-col gap-4">
            <div>
              <h2 id="history" className="font-display text-h5 font-bold text-ink-900">
                Your viewing history
              </h2>
              <p className="text-[13px] text-ink-500">
                The viewings you have already been on.
              </p>
            </div>

            <ul className="grid gap-3 sm:grid-cols-2">
              {past.map((viewing) => (
                <li key={viewing.id}>
                  <ViewingCard viewing={viewing} href={`/viewings/${viewing.id}`} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
