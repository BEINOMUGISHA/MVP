import { TicketCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { CreditWallet } from '@/components/wallet/credit-wallet';
import { getCurrentUser } from '@/lib/auth/session';
import { getPassWallet } from '@/lib/data/repository';
import type { PassWallet } from '@/lib/data/types';

export const metadata: Metadata = {
  title: 'My wallet — WEB INFO-NET',
  description:
    'Your viewing credits: how many viewings you can still make, when your passes run out, and every credit movement.',
};

/**
 * Load the wallet, without letting a failure escape into the render.
 *
 * The result is data *or* a reason, so the JSX below never has to be built
 * inside a `try`.
 */
async function loadWallet(): Promise<
  { ok: true; wallet: PassWallet | null } | { ok: false }
> {
  try {
    return { ok: true, wallet: await getPassWallet() };
  } catch {
    return { ok: false };
  }
}

export default async function WalletPage() {
  const user = await getCurrentUser();

  // The wallet belongs to an account. An anonymous visitor is offered the
  // door in rather than an empty screen.
  if (!user) {
    return (
      <AppShell title="My wallet" subtitle="Your viewing credits">
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={TicketCheck}
              title="Sign in to see your wallet"
              description="Your viewing credits live in your account, so you can see what is left, when your pass runs out and every credit you have used."
              action={{ label: 'Sign in', href: '/sign-in' }}
              secondaryAction={{ label: 'Browse viewing passes', href: '/passes' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const result = await loadWallet();

  if (!result.ok) {
    return (
      <AppShell title="My wallet" subtitle={`${user.fullName} · viewing credits`}>
        <Card>
          <CardContent className="py-4">
            <ErrorState
              layout="page"
              title="We could not load your wallet"
              description="Your credits are safe. Check your connection and try again."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const wallet = result.wallet;

  if (!wallet) {
    return (
      <AppShell title="My wallet" subtitle={`${user.fullName} · viewing credits`}>
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={TicketCheck}
              title="No wallet yet"
              description="Buy a viewing pass and your credits will appear here, ready to spend on any eligible property."
              action={{ label: 'Browse viewing passes', href: '/passes' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="My wallet"
      subtitle={`${user.fullName} · viewing credits`}
      actions={
        <Button size="sm" variant="primary" asChild className="hidden sm:inline-flex">
          <Link href="/passes">
            <TicketCheck aria-hidden />
            Buy a pass
          </Link>
        </Button>
      }
    >
      <CreditWallet wallet={wallet} />
    </AppShell>
  );
}
