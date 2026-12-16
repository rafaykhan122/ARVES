'use client';

import { useEffect, useRef } from 'react';

type PollingOptions = {
  enabled?: boolean;
  intervalMs?: number;
  dependencyKey?: string;
};

/** Background revalidation for active collaboration views.
 * The callback owns state updates; this hook only schedules safe refreshes.
 */
export function useCollaborationPolling(
  refresh: (background: boolean) => Promise<void>,
  { enabled = true, intervalMs = 7000, dependencyKey = '' }: PollingOptions = {},
) {
  const refreshRef = useRef(refresh);
  useEffect(() => { refreshRef.current = refresh; }, [refresh]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    let failures = 0;

    const run = async () => {
      if (cancelled || inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      try {
        await refreshRef.current(true);
        failures = 0;
      } catch {
        failures = Math.min(failures + 1, 3);
      } finally {
        inFlight = false;
      }
    };
    const schedule = () => {
      if (cancelled) return;
      const delay = intervalMs * 2 ** failures;
      timer = setTimeout(async () => { await run(); schedule(); }, delay);
    };
    const onFocus = () => { void run(); };
    const onVisibility = () => { if (document.visibilityState === 'visible') void run(); };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    schedule();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, intervalMs, dependencyKey]);
}
