'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PluginManifest } from '@/packages/plugin-sdk/src/index';
import type { ActivationSnapshot } from '@/src/supervisor/filesystem';
import { onPluginChange } from '../api/workspace-change';
import { pluginCenterApi } from '../api/plugin-center';
import { useStaticServiceHealth } from './use-static-service-health';

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Keep the last list for display on failure, but never expose stale controls
// or preview content as if activation could still be confirmed.
export function usePluginCenterState() {
  const [plugins, setPlugins] = useState<PluginManifest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [activation, setActivation] = useState<ActivationSnapshot | null>(null);
  const [view, setView] = useState<{ id: string; html: string; rendered?: boolean } | null>(null);
  const { health, refreshHealth } = useStaticServiceHealth();
  const operation = useRef(false);
  const reading = useRef<AbortController | null>(null);
  const pending = useRef(false);
  const [statusError, setStatusError] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const applySnapshot = useCallback((r: ActivationSnapshot) => {
    if (pending.current) return; // A later invalidation already requires a fresh read.
    setStatusError(false);
    setPlugins(r.plugins);
    setActivation(r);
    setView((v) => (v && r.statuses.some((s) => s.manifest.id === v.id && s.effective) ? v : null));
  }, []);
  const statusUnavailable = useCallback(() => {
    setActivation(null);
    setView(null);
    setStatusError(true);
  }, []);

  function refreshUnlessPending() {
    if (!pending.current) void refreshHealth();
  }

  async function readBack() {
    try {
      const snapshot = await pluginCenterApi.snapshot(AbortSignal.timeout(5000));
      applySnapshot(snapshot);
      return snapshot;
    } catch (e) {
      statusUnavailable();
      throw e;
    }
  }

  async function load() {
    await readBack();
    refreshUnlessPending();
  }
  // Collapse changes that arrive during a read or operation into one trailing
  // read. Never retry the operation, including after a lost response or 409.
  const reread = useCallback(
    async function reread(checkHealth = true) {
      if (operation.current || reading.current) {
        pending.current = true;
        return;
      }
      pending.current = false;
      const controller = new AbortController();
      reading.current = controller;
      setSyncing(true);
      const timeout = setTimeout(() => controller.abort(), 5000);
      if (checkHealth) void refreshHealth();
      try {
        const snapshot = await pluginCenterApi.snapshot(controller.signal);
        if (reading.current === controller) applySnapshot(snapshot);
      } catch {
        if (reading.current === controller && !pending.current) statusUnavailable();
      } finally {
        clearTimeout(timeout);
        if (reading.current === controller) {
          reading.current = null;
          if (pending.current) void reread();
          else {
            setLoading(false);
            setSyncing(false);
          }
        }
      }
    },
    [applySnapshot, refreshHealth, statusUnavailable],
  );
  useEffect(() => {
    void reread(false); // useStaticServiceHealth handles its own first read.
    const unsubscribe = onPluginChange(() => void reread());
    return () => {
      unsubscribe();
      reading.current?.abort();
      reading.current = null;
      pending.current = false;
    };
  }, [reread]);
  useEffect(() => {
    if (health?.state !== 'ready') setView((v) => (v ? { ...v, rendered: false } : v));
  }, [health?.state]);
  async function run(label: string, task: () => Promise<void>) {
    if (operation.current || reading.current) return;
    operation.current = true;
    setBusy(label);
    setError('');
    setNotice('');
    try {
      await task();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      operation.current = false;
      setBusy('');
      if (pending.current) {
        setNotice('');
        void reread();
      }
    }
  }
  async function openView(id: string) {
    await run('加载静态预览', async () => {
      const [preview] = await Promise.all([pluginCenterApi.preview(id), refreshHealth()]);
      setView(preview);
    });
  }

  const locked = !!busy || loading || syncing;
  const stateLocked = locked || statusError || !activation;
  return {
    center: {
      plugins,
      loading,
      busy,
      error,
      notice,
      activation,
      statusError,
      health,
      view,
      setView,
      openView,
      locked,
      stateLocked,
      refresh: () => run('刷新列表', load),
    },
    run,
    load,
    readBack,
    applySnapshot,
    refreshUnlessPending,
    refreshHealth,
    setError,
    setNotice,
  };
}
