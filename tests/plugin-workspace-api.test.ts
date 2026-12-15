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

test('invalid or unavailable activation status rejects the workspace', async (t) => {
  let status = 200;
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url === '/api/plugins' ? Response.json({}, { status }) : Response.json({ state: 'ready' }),
  );
  const { signal } = new AbortController();
  await assert.rejects(readWorkspace(signal), /invalid workspace response/);
  status = 503;
  await assert.rejects(readWorkspace(signal), /workspace unavailable/);
});

test('static service failure preserves eligibility for native views', async (t) => {
  const snapshot = { statuses: [{ effective: true }], token: 'current' };
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url === '/api/plugins' ? Response.json(snapshot) : Response.json({}, { status: 503 }),
  );
  assert.deepEqual(await readWorkspace(new AbortController().signal), { snapshot, health: null });
});
