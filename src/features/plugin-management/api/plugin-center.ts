import type { PluginManifest } from '@/packages/plugin-sdk/src/index';
import type { ActivationSnapshot, UninstallPlan } from '@/src/supervisor/filesystem';
import type { BuiltinPlan } from '../model/builtin-catalog';

export type PackagePreview = { manifest: PluginManifest; files: number; bytes: number; sha256: string };
export type InstallReceipt = { id: string; installed: boolean; restoredData: boolean };
type Removal = { removed: string[]; retained: string[]; purged: string[] };
const endpoint = '/api/plugins';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: 'no-store', ...init });
  const body = await r.json();
  if (!r.ok) throw Error(body.error ?? '请求失败');
  return body as T;
}

function post<T>(action: string, body: unknown) {
  return request<T>(endpoint + '?action=' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export const pluginCenterApi = {
  async snapshot(signal: AbortSignal) {
    const snapshot = await request<ActivationSnapshot>(endpoint, { signal });
    if (!snapshot?.token || !Array.isArray(snapshot.plugins) || !Array.isArray(snapshot.statuses))
      throw Error('插件状态无效');
    return snapshot;
  },
  inspect(file: File) {
    return request<PackagePreview>(endpoint + '?action=inspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
  },
  install(file: File, sha256: string) {
    return request<InstallReceipt>(endpoint + '?action=install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-LifeOS-Package-SHA256': sha256 },
      body: file,
    });
  },
  installBuiltin(plan: BuiltinPlan) {
    return post<{ id: string; restoredData: boolean }>('builtin-install', plan);
  },
  upgradeBuiltin(plan: BuiltinPlan, rollback: boolean) {
    return post<ActivationSnapshot>(rollback ? 'builtin-rollback' : 'builtin-upgrade', plan);
  },
  toggle(id: string, enabled: boolean, token: string) {
    return post<ActivationSnapshot>('activate', { id, enabled, token });
  },
  preview(id: string) {
    return request<{ id: string; html: string }>(endpoint + '?view=' + encodeURIComponent(id));
  },
  plan(id: string) {
    return request<UninstallPlan>(endpoint + '?plan=' + encodeURIComponent(id));
  },
  uninstall({ id, token }: UninstallPlan, data: 'keep' | 'purge', confirmation: string) {
    return post<Removal>('uninstall', {
      id,
      token,
      data,
      ...(data === 'purge' ? { confirmPurge: confirmation } : {}),
    });
  },
};
