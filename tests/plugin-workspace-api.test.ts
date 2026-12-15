import assert from 'node:assert/strict';
import test from 'node:test';
import { readWorkspace } from '../src/features/plugin-management/api/workspace.ts';

test('workspace reads fresh status and health with the same cancellation signal', async (t) => {
  const controller = new AbortController();
  const urls: string[] = [];
  const snapshot = { statuses: [], plugins: [], token: 'current' };
  const health = { state: 'ready' };
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    urls.push(url);
    assert.equal(options.signal, controller.signal);
    assert.equal(options.cache, 'no-store');
    return Response.json(url === '/api/plugins' ? snapshot : health);
  });
  assert.deepEqual(await readWorkspace(controller.signal), { snapshot, health });
  assert.deepEqual(urls.sort(), ['/api/plugins', '/api/plugins?health=static']);
});

test('invalid status or failed health rejects the whole workspace snapshot', async (t) => {
  let invalid = true;
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url === '/api/plugins') return Response.json(invalid ? {} : { statuses: [] });
    return Response.json({}, { status: invalid ? 200 : 503 });
  });
  const { signal } = new AbortController();
  await assert.rejects(readWorkspace(signal), /invalid workspace response/);
  invalid = false;
  await assert.rejects(readWorkspace(signal), /workspace unavailable/);
});
