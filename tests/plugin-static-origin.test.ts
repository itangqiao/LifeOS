import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { createStaticOrigin } from '../src/supervisor/static-origin.ts';
const html='<h1>Independent page</h1><script>throw Error("must not run")</script>';
async function fixture(fn:(base:string,port:number)=>Promise<void>,shellPort?:string,httpsParent?:string){
 const server=createStaticOrigin({preview:async id=>{
  if(id!=='demo.notes')throw Error('internal store path');
  return {id,html};
 }},'',shellPort,httpsParent);
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const address=server.address();if(!address||typeof address==='string')throw Error('unexpected address');
 try{await fn('http://127.0.0.1:'+address.port,address.port);}finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
}
test('separate origin returns static HTML with restrictive security headers',()=>fixture(async base=>{
 const r=await fetch(base+'/view/demo.notes');assert.equal(r.status,200);
 assert.equal(r.headers.get('content-type'),'text/html; charset=utf-8');
 const csp=r.headers.get('content-security-policy')??'';
 assert.equal(csp.split('; ').at(-1),'frame-ancestors http://127.0.0.1:43127 http://localhost:43127');
 assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('access-control-allow-origin'),null);
 assert.match(csp,/\bsandbox;/);assert.match(csp,/script-src 'none'/);assert.match(csp,/form-action 'none'/);
 assert.equal(await r.text(),html);
}));
test('alternate Shell port replaces the default frame ancestors and preserves sandbox restrictions',()=>fixture(async base=>{
 const r=await fetch(base+'/view/demo.notes');
 assert.equal(r.status,200);
 const csp=r.headers.get('content-security-policy')??'';
 assert.equal(csp.split('; ').at(-1),'frame-ancestors http://127.0.0.1:3002 http://localhost:3002');
 assert.match(csp,/\bsandbox;/);assert.match(csp,/script-src 'none'/);assert.match(csp,/form-action 'none'/);
 await r.text();
},'3002'));
test('static origin rejects a conflicting port and malformed ancestor configuration',()=>{
 for(const value of ['3001','0','65536','3002; frame-ancestors *']){
  assert.throws(()=>createStaticOrigin({preview:async id=>({id,html})},'',value),/LIFEOS_SHELL_PORT/);
 }
});
test('static origin exposes neither admin API nor arbitrary resource paths',()=>fixture(async base=>{
 for(const path of ['/api/plugins','/view/demo.other','/view/demo.notes/receipt.json','/view/demo.notes?file=secret','/view/%2e%2e','/view/demo%2fnotes']){
  const r=await fetch(base+path);assert.equal(r.status,404,path);assert.doesNotMatch(await r.text(),/internal store path/);
 }
 assert.equal((await fetch(base+'/view/demo.notes',{method:'POST',body:'x'})).status,405);
}));
test('static origin rejects foreign Host headers and exposes only basic health',()=>fixture(async(base,port)=>{
 const status=await new Promise<number|undefined>((resolve,reject)=>{
  const r=request({hostname:'127.0.0.1',port,path:'/health',headers:{Host:'example.test'}},res=>{res.resume();resolve(res.statusCode);});r.on('error',reject);r.end();
 });
 assert.equal(status,403);const health=await fetch(base+'/health');assert.equal(health.status,200);assert.equal(await health.text(),'LifeOS static origin ready');
}));

test('optional exact HTTPS shell ancestor retains static origin sandbox and existing HTTP parents',()=>fixture(async base=>{
 const r=await fetch(base+'/view/demo.notes');const csp=r.headers.get('content-security-policy')??'';assert.equal(r.status,200);assert.equal(csp.split('; ').at(-1),'frame-ancestors http://127.0.0.1:3002 http://localhost:3002 https://lifeos.webdeck.test:3444');assert.match(csp,/\bsandbox;/);assert.match(csp,/script-src 'none'/);assert.match(csp,/connect-src 'none'/);await r.text();
},'3002','https://lifeos.webdeck.test:3444'));
test('HTTPS static ancestor rejects insecure or injected values',()=>{for(const value of ['http://other.test','https://other.test/path','https://other.test; frame-ancestors *','https://u:p@other.test'])assert.throws(()=>createStaticOrigin({preview:async id=>({id,html})},'','3000',value),/Invalid HTTPS shell ancestor/);});
