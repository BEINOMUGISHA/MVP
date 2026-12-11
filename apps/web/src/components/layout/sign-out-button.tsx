'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Button } from '@/components/ui/button';

import { endWebSession } from '@/lib/auth/sign-out';

/**
 * The sign-out button.
 *
 * It revokes the session on the server and clears the cookie, then sends the
 * person back to the public site — where nothing they had signed in to is on
 * show. The button says what it is doing while it is doing it, so a slow
 * network does not look like a broken button.
 */
export function SignOutButton({
  className,
  variant = 'outline',
  size = 'sm',
}: {
  className?: string;
  variant?: 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  async function signOut() {
    setBusy(true);

    await endWebSession();

    router.replace('/');
    router.refresh();
  }

  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      onClick={signOut}
      loading={busy}
      loadingText="Signing out"
    >
      <LogOut aria-hidden />
      Sign out
    </Button>
  );
}
