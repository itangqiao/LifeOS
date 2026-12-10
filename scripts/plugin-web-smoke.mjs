import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const base='http://127.0.0.1:3000',url=base+'/api/plugins';
const bytes=await readFile(process.argv[2]);
async function post(action,body,headers={},expected=200){
 const r=await fetch(url+'?action='+action,{method:'POST',headers:{origin:base,...headers},body});
 const value=await r.json();assert.equal(r.status,expected,JSON.stringify(value));return value;
}
assert.match(await (await fetch(base+'/plugins')).text(),/插件管理/);
const oct={'content-type':'application/octet-stream'};
await post('inspect',bytes,{...oct,origin:'https://example.com'},403);
const preview=await post('inspect',bytes,oct);
assert.equal(preview.manifest.id,'ci.web');
await post('install',bytes,{...oct,'x-lifeos-package-sha256':'0'.repeat(64)},409);
await post('install',bytes,{...oct,'x-lifeos-package-sha256':preview.sha256},201);
assert.equal((await (await fetch(url)).json()).plugins.length,1);
const plan=await (await fetch(url+'?plan=ci.web')).json();
const json={'content-type':'application/json'};
await post('uninstall',JSON.stringify({id:'ci.web',token:plan.token,data:'purge'}),json,400);
const result=await post('uninstall',JSON.stringify({id:'ci.web',token:plan.token,data:'keep'}),json);
assert.deepEqual(result.removed,['ci.web']);assert.deepEqual((await (await fetch(url)).json()).plugins,[]);
console.log('Plugin web lifecycle smoke passed');
