'use client';

import { LogOut, Sparkles, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Avatar } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import { endWebSession } from '@/lib/auth/sign-out';

/**
 * The account menu.
 *
 * It is the one place a signed-in person can reach their own account and end
 * their session, and it is here rather than buried in a settings page
 * because both are wanted often and neither is wanted deeply.
 *
 * The button that opens it used to be a picture of an avatar and nothing
 * else: it looked like a control and did nothing when it was pressed. Now it
 * opens the menu.
 */
export function AccountMenu({
  userName,
  avatarUrl,
  accountHref = '/account',
}: {
  /** The signed-in person's name. */
  userName: string;
  avatarUrl?: string;
  /** Where "Your account" goes. */
  accountHref?: string;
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
    <DropdownMenu
      label="Account menu"
      trigger={
        <DropdownMenuTrigger className="rounded-full border-0 bg-transparent p-0 shadow-none hover:bg-transparent">
          <Avatar name={userName} src={avatarUrl} size="sm" verified />
        </DropdownMenuTrigger>
      }
    >
      <DropdownMenuContent>
        <DropdownMenuLabel className="normal-case tracking-normal">{userName}</DropdownMenuLabel>
        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={() => router.push(accountHref)}>
          <UserRound className="size-4 shrink-0 text-ink-400" aria-hidden />
          Your account
        </DropdownMenuItem>

        <DropdownMenuItem onClick={() => router.push('/getting-started')}>
          <Sparkles className="size-4 shrink-0 text-ink-400" aria-hidden />
          Quick guide
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem destructive onClick={signOut} disabled={busy}>
          <LogOut className="size-4 shrink-0" aria-hidden />
          {busy ? 'Signing out…' : 'Sign out'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
