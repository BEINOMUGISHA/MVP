import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { DashboardDestination, SessionUser } from '@webinfo-net/shared';

import { getAccountState, signOut as endSession } from '@/lib/auth';
import { isSignedIn, restoreSession } from '@/lib/session';

/**
 * Who is using the phone.
 *
 * The session is restored once, when the app starts, and the account is
 * fetched after it — so the profile screen shows the person's name rather
 * than a spinner, and a signed-out person never sees a flash of somebody
 * else's details.
 */
export interface SessionContextValue {
  /** The signed-in account, or null when nobody is signed in. */
  user: SessionUser | null;
  /**
   * The dashboard the account belongs to.
   *
   * Worked out by the backend from the role and the memberships, and used to
   * open the right screen after signing in and to keep one person out of
   * another person's area.
   */
  dashboard: DashboardDestination | null;
  /** Whether the session is still being restored. */
  restoring: boolean;
  /** Whether somebody is signed in. */
  signedIn: boolean;
  /** End the session and forget it on the device. */
  signOut: () => Promise<void>;
  /** Re-read the account, after something on the screen changed it. */
  refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [dashboard, setDashboard] = useState<DashboardDestination | null>(null);
  const [restoring, setRestoring] = useState(true);

  const refresh = useCallback(async () => {
    const state = await getAccountState();

    setUser(state?.user ?? null);
    setDashboard(state?.dashboard ?? null);
  }, []);

  useEffect(() => {
    let cancelled = false;

    restoreSession()
      .then(async () => {
        if (cancelled) return;
        if (!isSignedIn()) return;

        const state = await getAccountState();
        if (cancelled) return;

        setUser(state?.user ?? null);
        setDashboard(state?.dashboard ?? null);
      })
      .finally(() => {
        if (cancelled) return;
        setRestoring(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = useCallback(async () => {
    await endSession();
    setUser(null);
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      user,
      dashboard,
      restoring,
      signedIn: user !== null,
      signOut,
      refresh,
    }),
    [user, dashboard, restoring, signOut, refresh],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/**
 * The session, from anywhere in the app.
 */
export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);

  if (!value) {
    throw new Error('useSession must be used inside a SessionProvider.');
  }

  return value;
}
