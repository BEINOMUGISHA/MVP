import { makeFunctionReference } from 'convex/server';
import { useCallback, useEffect, useState } from 'react';

import { useAsync } from '@/hooks/use-async';
import type { AsyncState } from '@/hooks/use-async';
import { convexClient } from '@/lib/convex';
import { getSessionToken } from '@/lib/session';
import { getAgencyId } from '@/lib/workspace';
import type { getAgencyOverview } from '@/lib/workspace';

const agencyOverviewQuery = makeFunctionReference<'query'>('agencyDashboard:agencyOverview');

type AgencyOverview = NonNullable<Awaited<ReturnType<typeof getAgencyOverview>>>;

/**
 * Load something that belongs to the agency.
 *
 * Almost every screen in the workspace is about the agency rather than about
 * the person looking at it, and nearly all of the agency's calls need the
 * agency's id. The id is read from the workspace — the call that already
 * carries the agent's own record — so the screens do not each ask for it.
 */
export function useAgencyData<T>(load: (agencyId: string) => Promise<T>): AsyncState<T> {
  return useAsync(async () => {
    const agencyId = await getAgencyId();

    return load(agencyId);
  }, []);
}

/** Subscribe to agency overview changes instead of waiting for a screen reload. */
export function useLiveAgencyOverview(): AsyncState<AgencyOverview> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<AsyncState<AgencyOverview>>({
    data: null,
    loading: true,
    error: null,
    reload: () => undefined,
  });

  const reload = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: null }));
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: () => void = () => undefined;

    getAgencyId().then(
      (agencyId) => {
        if (cancelled) return;
        if (!convexClient) {
          setState({
            data: null,
            loading: false,
            error: 'No Convex deployment is configured.',
            reload,
          });
          return;
        }

        const token = getSessionToken();
        const watch = convexClient.watchQuery(agencyOverviewQuery, {
          agencyId,
          ...(token ? { token } : {}),
        });

        const update = () => {
          if (cancelled) return;
          try {
            const data = watch.localQueryResult() as AgencyOverview | undefined;
            if (data) setState({ data, loading: false, error: null, reload });
          } catch (cause) {
            setState({
              data: null,
              loading: false,
              error:
                cause instanceof Error ? cause.message : 'The live report could not be loaded.',
              reload,
            });
          }
        };

        unsubscribe = watch.onUpdate(update);
        update();
      },
      (cause: unknown) => {
        if (cancelled) return;
        setState({
          data: null,
          loading: false,
          error: cause instanceof Error ? cause.message : 'The agency could not be loaded.',
          reload,
        });
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [attempt, reload]);

  return state;
}
