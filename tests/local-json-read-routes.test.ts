import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const routes = [
  ['managed-tools', 'managed-query', 'readManagedSnapshot', '动态工具记录暂不可读取'],
  ['runtime-approvals', 'approval-query', 'readApprovalSnapshot', '审批记录暂不可读取，请检查本机审批目录。'],
  ['runtime-runs', 'run-query', 'readRunSnapshot', '运行记录暂不可读取，请检查本机收据。'],
] as const;

test('local snapshot routes preserve data, request guards and error contracts', async (t) => {
  const handles = registerHooks({
    resolve(specifier, context, next) {
      const route = routes.find(([, module]) => specifier === '@/src/supervisor/' + module);
      if (route) {
        const [, module, reader] = route;
        const source = `let fail = false; export const setFailure = () => { fail = true; }; export async function ${reader}() { if (fail) throw Error('backend-only detail'); return { fixture: ${JSON.stringify(module)} }; }`;
        return { url: 'data:text/javascript,' + encodeURIComponent(source), shortCircuit: true };
      }
      if (specifier === '@/src/server/http/local-json') {
        return next(new URL('../src/server/http/local-json.ts', import.meta.url).href, context);
      }
      return next(specifier, context);
    },
  });
  try {
    for (const [endpoint, module, , message] of routes) {
      await t.test(endpoint, async (t) => {
        const { GET } = await import(`../app/api/${endpoint}/route.ts`);
        const request = (host: string, site?: string) => new Request('http://127.0.0.1:43127/api/' + endpoint, {
          headers: { host, ...(site ? { 'sec-fetch-site': site } : {}) },
        });
        const ok = await GET(request('127.0.0.1:43127'));
        assert.equal(ok.status, 200);
        assert.deepEqual(await ok.json(), { fixture: module });
        for (const forbidden of [request('example.test'), request('127.0.0.1:43127', 'cross-site')]) {
          const response = await GET(forbidden);
          assert.equal(response.status, 403);
          assert.equal(response.headers.get('cache-control'), 'no-store');
        }
        const { setFailure } = await import('@/src/supervisor/' + module);
        setFailure();
        const log = t.mock.method(console, 'error', () => {});
        const failed = await GET(request('127.0.0.1:43127'));
        assert.equal(failed.status, 503);
        assert.deepEqual(await failed.json(), { error: message });
        assert.equal(failed.headers.get('cache-control'), 'no-store');
        assert.equal(failed.headers.get('x-content-type-options'), 'nosniff');
        assert.equal(log.mock.callCount(), 1);
      });
    }
  } finally {
    handles.deregister();
  }
});
