import assert from 'node:assert/strict';

// Route only synthetic data in a fresh context. The second tab emits real
// storage events while the first tab's mutation response is deliberately held.
export async function verifyPluginCenterSync(browser, origin) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, colorScheme: 'light', serviceWorkers: 'block',
  });
  try {
    const page = await context.newPage();
    const other = await context.newPage();
    const manifest = { id: 'fixture.sync', name: '同步检查', version: '1.0.0', kind: 'native', entrypoints: { ui: 'dist/index.html' }, dependencies: [] };
    const snapshot = (effective) => ({
      token: effective ? 'on' : 'off', plugins: [manifest],
      statuses: [{ manifest, effective, desiredEnabled: effective, blockedBy: [] }],
    });
    const button = (name) => page.getByRole('button', { name, exact: true });
    let current = false, offline = false, reads = 0, writes = 0;
    let mutation, readGate;
    await other.route(origin + '/plugins', (route) => route.fulfill({ contentType: 'text/html', body: 'peer' }));
    await other.goto(origin + '/plugins');
    await page.route('**/api/**', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/plugin-catalog') {
        return route.fulfill({ json: { checkedAt: new Date().toISOString(), entries: [{
          ...manifest, source: 'static', children: [], dependents: [], businessResources: 0,
          desiredEnabled: current, staticEffective: current,
        }] } });
      }
      if (url.pathname === '/api/plugins') {
        if (url.search === '?action=activate') { writes++; return mutation.promise.then((reply) => route.fulfill(reply)); }
        if (url.search === '?health=static') return route.fulfill(offline
          ? { status: 503, json: {} } : { json: { state: 'ready', checkedAt: new Date().toISOString() } });
        if (!url.search) {
          reads++;
          const json = snapshot(current);
          return Promise.resolve(readGate?.promise).then(() => route.fulfill({ json }));
        }
      }
      return route.fulfill({ status: 404, json: {} });
    });
    await other.evaluate(() => localStorage.setItem('lifeos-theme', 'light'));
    await page.goto(origin + '/plugins');
    await button('启用').waitFor();
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
    for (const success of [true, false]) {
      const before = reads;
      mutation = Promise.withResolvers();
      const writing = page.waitForRequest(origin + '/api/plugins?action=activate');
      await button('启用').click();
      await writing;
      // Two signals must produce one read, even after a rejected write.
      current = !success;
      offline = !success;
      await page.evaluate(() => {
        window.syncCount = 0;
        window.onstorage = (e) => { if (e.key === 'lifeos:plugin-change') window.syncCount++; };
      });
      await other.evaluate(() => {
        for (let i = 0; i < 2; i++) localStorage.setItem('lifeos:plugin-change', crypto.randomUUID());
      });
      await page.waitForFunction(() => window.syncCount === 2);
      readGate = Promise.withResolvers();
      const reading = page.waitForRequest(origin + '/api/plugins');
      const readback = page.waitForResponse(origin + '/api/plugins');
      mutation.resolve(success ? { json: snapshot(true) } : { status: 409, json: { error: '过期操作' } });
      await reading;
      await page.locator('.plugin-working').waitFor({ state: 'hidden' });
      assert(await button('启用').isDisabled());
      readGate.resolve();
      await readback;
      await button(current ? '停用' : '启用').waitFor();
      assert.equal(reads - before, 1);
    }
    await page.getByText('过期操作', { exact: true }).waitFor();
    await button('详情').click();
    await page.getByText('共享页面服务异常', { exact: true }).waitFor();
    offline = false;
    await button('重新检查').click();
    await page.getByText('共享页面服务就绪', { exact: false }).waitFor();
    assert.equal(writes, 2);
  } finally {
    await context.close();
  }
}
