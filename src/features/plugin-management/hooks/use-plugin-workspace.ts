'use client';
import { useEffect, useState } from 'react';
import type { ActivationSnapshot } from '@/src/supervisor/filesystem';
import type { ServiceHealth } from '@/src/supervisor/service-health';
import { readWorkspace } from '../api/workspace';
import { onPluginChange } from '../api/workspace-change';

export type AppWorkspaceState = {
  snapshot: ActivationSnapshot | null;
  health: ServiceHealth | null;
  loading: boolean;
  error: boolean;
};
const initial: AppWorkspaceState = { snapshot: null, health: null, loading: true, error: false };
/** Refresh on entry, explicit action or a confirmed change in another tab.
 * A failed status read removes entries rather than serving stale eligibility. */
export function usePluginWorkspace() {
  const [state, setState] = useState<AppWorkspaceState>(initial);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true,
      busy = false, pending = false;
    let controller: AbortController | undefined;
    const refresh = async () => {
      if (!active) return;
      if (busy) { pending = true; return; }
      busy = true;
      const request = new AbortController();
      controller = request;
      const timeout = setTimeout(() => request.abort(), 5000);
      try {
        const { snapshot, health } = await readWorkspace(request.signal);
        if (active) setState({ snapshot, health, loading: false, error: false });
      } catch {
        request.abort();
        if (active) setState({ snapshot: null, health: null, loading: false, error: true });
      } finally {
        clearTimeout(timeout);
        controller = undefined;
        busy = false;
        if (active && pending) { pending = false; void refresh(); }
      }
    };
    void refresh();
    const unsubscribe = onPluginChange(() => void refresh());
    return () => {
      active = false;
      controller?.abort();
      unsubscribe();
    };
  }, [revision]);
  return {
    ...state,
    refresh: () => {
      if (state.loading) return;
      setState((previous) => ({ ...previous, loading: true }));
      setRevision((n) => n + 1);
    },
  };
}
