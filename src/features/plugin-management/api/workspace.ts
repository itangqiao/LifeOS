import type { ActivationSnapshot } from '@/src/supervisor/filesystem';
import type { ServiceHealth } from '@/src/supervisor/service-health';

async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', signal });
  if (!response.ok) throw new Error('workspace unavailable');
  return response.json();
}

export function readStaticHealth(signal: AbortSignal) {
  return read<ServiceHealth>('/api/plugins?health=static', signal);
}

export async function readWorkspace(signal: AbortSignal) {
  const [snapshot, health] = await Promise.all([
    read<ActivationSnapshot>('/api/plugins', signal),
    // Native views remain usable when only the static report service is down.
    readStaticHealth(signal).catch(() => null),
  ]);
  if (!Array.isArray(snapshot?.statuses)) throw new Error('invalid workspace response');
  return { snapshot, health };
}
