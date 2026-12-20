import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import type { DashboardDestination, SessionUser } from '@webinfo-net/shared';

import { Text } from '@/components/ui/text';
import { getAccountState, signOut as endSession } from '@/lib/auth';
import { convexQuery, isSignedIn, restoreSession } from '@/lib/session';
import { useLocale } from '@/providers/locale-provider';
import { isReadyAppLocale } from '@webinfo-net/shared';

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
  /** A session restoration or refresh error, when the backend is unavailable. */
  error: string | null;
  /** End the session and forget it on the device. */
  signOut: () => Promise<void>;
  /** Re-read the account, after something on the screen changed it. */
  refresh: () => Promise<void>;
  /** Apply a signed-in account returned by a successful authentication action. */
  setAccount: (user: SessionUser, dashboard: DashboardDestination | null) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { setLocale } = useLocale();
  const [user, setUser] = useState<SessionUser | null>(null);
  const userId = user?.id;
  const [dashboard, setDashboard] = useState<DashboardDestination | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const state = await getAccountState();
      setUser(state?.user ?? null);
      setDashboard(state?.dashboard ?? null);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not refresh your session.');
    }
  }, []);

  const setAccount = useCallback(
    (nextUser: SessionUser, nextDashboard: DashboardDestination | null) => {
      setUser(nextUser);
      setDashboard(nextDashboard);
      setError(null);
      setRestoring(false);
    },
    [],
  );

  useEffect(() => {
    if (!userId) return;
    void convexQuery<{ profile?: { preferredLanguage?: unknown } | null }>('users:me')
      .then((result) => {
        const preferredLanguage = result?.profile?.preferredLanguage;
        if (isReadyAppLocale(preferredLanguage)) setLocale(preferredLanguage);
      })
      .catch(() => {
        // A temporarily unavailable profile does not block account access.
      });
  }, [userId, setLocale]);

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
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : 'Could not restore your session.');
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
    await Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]).catch(() => {
      // A cache that cannot be cleared does not block sign-out.
    });
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      user,
      dashboard,
      restoring,
      error,
      signedIn: user !== null,
      signOut,
      refresh,
      setAccount,
    }),
    [user, dashboard, restoring, error, signOut, refresh, setAccount],
  );

  return (
    <SessionContext.Provider value={value}>
      {error ? (
        <View
          accessibilityRole="alert"
          className="mx-4 mt-2 flex-row items-center gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3"
        >
          <Text className="flex-1 text-xs text-foreground">{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => void refresh()}>
            <Text className="text-xs font-semibold text-primary">Retry</Text>
          </Pressable>
        </View>
      ) : null}
      {children}
    </SessionContext.Provider>
  );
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
