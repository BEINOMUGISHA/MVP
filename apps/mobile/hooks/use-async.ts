import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The state of a call that loads something.
 */
export interface AsyncState<T> {
  /** The data, once it has arrived. */
  data: T | null;
  /** Whether the call is in flight. */
  loading: boolean;
  /** The message from a call that failed. */
  error: string | null;
  /** Run the call again. */
  reload: () => void;
}

/** What the hook remembers between renders. */
interface InternalState<T> {
  /** The call this state belongs to. */
  attempt: number;
  /** Whether the call has come back. */
  status: 'loading' | 'ready' | 'error';
  /** The data, once it has arrived. */
  data: T | null;
  /** The message from a call that failed. */
  error: string | null;
}

/**
 * Load something, and keep the screen honest about it.
 *
 * The three states — loading, loaded and failed — are the whole of what a
 * screen has to say about a call. A screen that shows a spinner forever
 * because a call failed is worse than one that says what went wrong, so the
 * failure is kept and shown.
 *
 * A call that arrives after the screen has moved on is discarded, because
 * setting state on an unmounted screen is the warning React complains about,
 * and because the answer is no longer wanted.
 */
export function useAsync<T>(
  load: () => Promise<T>,
  dependencies: readonly unknown[] = [],
): AsyncState<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<InternalState<T>>({
    attempt: 0,
    status: 'loading',
    data: null,
    error: null,
  });

  // The load function is usually written inline, so it is a new function on
  // every render. The ref keeps the latest one without making the effect run
  // again — the effect runs when the caller's dependencies change, which is
  // what the caller says the call depends on.
  const loader = useRef(load);

  useEffect(() => {
    loader.current = load;
  });

  useEffect(() => {
    let cancelled = false;

    loader.current().then(
      (data) => {
        if (cancelled) return;
        setState({ attempt, status: 'ready', data, error: null });
      },
      (cause: unknown) => {
        if (cancelled) return;
        setState({
          attempt,
          status: 'error',
          data: null,
          error: cause instanceof Error ? cause.message : 'Something went wrong.',
        });
      },
    );

    return () => {
      cancelled = true;
    };
    // The dependencies are the caller's choice — they say what the call
    // depends on, and the effect follows them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencies, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  // A call that is in flight has not arrived yet, so the screen is loading
  // until the state belongs to the call that is running.
  const loading = state.status === 'loading' || state.attempt !== attempt;

  return { data: state.data, loading, error: state.error, reload };
}
