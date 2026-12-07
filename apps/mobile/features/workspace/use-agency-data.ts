import { useAsync } from '@/hooks/use-async';
import type { AsyncState } from '@/hooks/use-async';
import { getAgencyId } from '@/lib/workspace';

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
