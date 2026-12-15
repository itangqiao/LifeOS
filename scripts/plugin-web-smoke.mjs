import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const base='http://127.0.0.1:43127',url=base+'/api/plugins';
const bytes=await readFile(process.argv[2]);
async function post(action,body,headers={},expected=200){
 const r=await fetch(url+'?action='+action,{method:'POST',headers:{origin:base,...headers},body});
 const value=await r.json();assert.equal(r.status,expected,JSON.stringify(value));return value;
}
assert.match(await (await fetch(base+'/plugins')).text(),/插件管理/);
// Exercise the shared HTTP boundary through the real Next.js route exports.
for (const path of ['plugins', 'plugin-catalog', 'plugin-delivery', 'plugin-removal-status']) {
  const endpoint = base + '/api/' + path;
  const denied = await fetch(endpoint, { headers: { 'sec-fetch-site': 'cross-site' } });
  assert.equal(denied.status, 403, path);
  assert.deepEqual(await denied.json(), { error: '拒绝跨来源请求' });
  const allowed = await fetch(endpoint);
  assert.equal(allowed.status, 200, path);
  for (const response of [denied, allowed]) {
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  }
}
const delivery = base + '/api/plugin-delivery';
for (const [origin, body, expected] of [
  ['https://example.com', '{', 403],
  [base, '{', 400],
  [base, 'x'.repeat(16385), 413],
]) {
  const res = await fetch(delivery, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body,
  });
  assert.equal(res.status, expected);
}
await post('builtin-install', '{', { 'content-type': 'application/json' }, 400);
await post('webdeck-start', 'x'.repeat(1025), { 'content-type': 'application/json' }, 413);
const oct={'content-type':'application/octet-stream'};
await post('inspect',bytes,{...oct,origin:'https://example.com'},403);
const preview=await post('inspect',bytes,oct);
assert.equal(preview.manifest.id,'ci.web');
await post('install',bytes,{...oct,'x-lifeos-package-sha256':'0'.repeat(64)},409);
await post('install',bytes,{...oct,'x-lifeos-package-sha256':preview.sha256},201);
assert.equal((await (await fetch(url)).json()).plugins.length,1);
const json={'content-type':'application/json'};
assert.equal((await fetch(url+'?view=ci.web')).status,409);
const initial=await (await fetch(url)).json();
const active=await post('activate',JSON.stringify({id:'ci.web',enabled:true,token:initial.token}),json);
assert.equal(active.statuses[0].effective,true);
const page=await fetch(url+'?view=ci.web');assert.equal(page.status,200);assert.match((await page.json()).html,/LifeOS/);
await post('activate',JSON.stringify({id:'ci.web',enabled:false,token:initial.token}),json,409);
await post('activate',JSON.stringify({id:'ci.web',enabled:false,token:active.token}),json);
assert.equal((await fetch(url+'?view=ci.web')).status,409);
const plan=await (await fetch(url+'?plan=ci.web')).json();
await post('uninstall',JSON.stringify({id:'ci.web',token:plan.token,data:'purge'}),json,400);
const result=await post('uninstall',JSON.stringify({id:'ci.web',token:plan.token,data:'keep'}),json);
assert.deepEqual(result.removed,['ci.web']);assert.deepEqual((await (await fetch(url)).json()).plugins,[]);
console.log('Plugin web lifecycle smoke passed');
