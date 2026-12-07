import { CalendarPlus, TicketCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { BookingFlow } from '@/components/viewings/booking-flow';
import { getCurrentUser } from '@/lib/auth/session';
import { getBookableProperties, getPassWallet } from '@/lib/data/repository';

export const metadata: Metadata = {
  title: 'Book a viewing — WEB INFO-NET',
  description:
    'Pick the properties you want to see, choose a date and a time, and the agent will confirm your appointment.',
};

/**
 * Load everything the booking flow needs.
 */
async function loadBookingData(): Promise<
  | {
      ok: true;
      properties: Awaited<ReturnType<typeof getBookableProperties>>;
      wallet: Awaited<ReturnType<typeof getPassWallet>>;
    }
  | { ok: false }
> {
  try {
    const [properties, wallet] = await Promise.all([getBookableProperties(), getPassWallet()]);
    return { ok: true, properties, wallet };
  } catch {
    return { ok: false };
  }
}

/**
 * The booking flow.
 *
 * The listings on offer are the ones the customer's own pass reaches, and the
 * slot list comes from the backend, so the customer is never offered a time
 * that somebody else has already taken.
 */
export default async function BookViewingPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AppShell title="Book a viewing" subtitle="Choose your properties, date and time">
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={CalendarPlus}
              title="Sign in to book a viewing"
              description="Bookings live in your account, so the credit comes straight from your wallet and the address opens up when the agent confirms."
              action={{ label: 'Sign in', href: '/login' }}
              secondaryAction={{ label: 'Browse viewing passes', href: '/passes' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const result = await loadBookingData();

  if (!result.ok) {
    return (
      <AppShell title="Book a viewing" subtitle={user.fullName}>
        <Card>
          <CardContent className="py-4">
            <ErrorState
              layout="page"
              title="We could not load the booking form"
              description="Check your connection and try again. Nothing has been booked."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const { properties, wallet } = result;

  // The pass that still has credits on it.
  const pass = wallet?.passes.find(
    (entry) => entry.creditsAvailable > 0 && entry.effectiveStatus === 'active',
  );

  if (!pass) {
    return (
      <AppShell title="Book a viewing" subtitle={user.fullName}>
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={TicketCheck}
              title="You need a viewing pass first"
              description="A viewing pass is what authorises the viewing — it gives you the credits you spend on each property you see."
              action={{ label: 'Browse viewing passes', href: '/passes' }}
              secondaryAction={{ label: 'See my wallet', href: '/wallet' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Book a viewing"
      subtitle={`${user.fullName} · ${pass.creditsAvailable} credit${pass.creditsAvailable === 1 ? '' : 's'} available`}
      actions={
        <Button size="sm" variant="outline" asChild className="hidden sm:inline-flex">
          <Link href="/viewings">My viewings</Link>
        </Button>
      }
    >
      <div className="flex flex-col gap-6">
        {properties.length === 0 ? (
          <Card>
            <CardContent className="py-4">
              <EmptyState
                layout="page"
                icon={TicketCheck}
                title="Your pass does not reach any listings yet"
                description="The packages your pass covers list the properties you may view. Browse the catalogue for a pass that reaches the listings you want to see."
                action={{ label: 'Browse viewing passes', href: '/passes' }}
              />
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="py-5">
              <BookingFlow
                properties={properties}
                entitlementId={pass.id}
                availableCredits={pass.creditsAvailable}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
