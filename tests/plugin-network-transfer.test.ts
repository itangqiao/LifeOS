import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportConfig,importConfig,importEvidence,decodeJsonField,renderTransfer } from '../plugins/network-diagnostics/prototype/transfer.ts';
import { previewDraft,defaultDraft } from '../plugins/network-diagnostics/src/job-editor.ts';
import { startPrototype } from '../plugins/network-diagnostics/prototype/server.ts';
const request={schema:1,monitor:{schema:1,profile:'home',samples:3,egress:false},trigger:{kind:'manual'}};
const snapshot={schema:1,profile:'fixture',checkedAt:'2026-01-01T00:00:00.000Z',points:[{target:'www.google.com',path:'IPv4 直连',port:null,attempted:3,successful:0,failed:0,unavailable:3,medianMs:null}],egress:[],routes:[]};
test('config export and import round trip without approval or execution',()=>{
 assert.deepEqual(importConfig(exportConfig(request)),defaultDraft());
 const d=previewDraft(importConfig(exportConfig(request)));assert.ok(d.valid&&d.view.progress===null);
 assert.throws(()=>importConfig(JSON.stringify({...request,approval:'fake'})));
 assert.throws(()=>importConfig(' '.repeat(4097)));assert.throws(()=>decodeJsonField('json=a&json=b'));
});
test('evidence preserves unknown metrics, omits unknown fields and rejects bad sample counts',()=>{
 const s=importEvidence(JSON.stringify({...snapshot,private:'secret'}));const html=renderTransfer('evidence',false,s);
 assert.match(html,/0 \/ 0 \/ 3/);assert.match(html,/未确认/);assert.doesNotMatch(html,/secret/);
 assert.throws(()=>importEvidence(JSON.stringify({...snapshot,points:[{...snapshot.points[0],successful:3}]})));
 assert.throws(()=>importEvidence(' '.repeat(32769)));
});
test('loopback imports require same-origin and never expose saved state',async()=>{
 const server=await startPrototype();
 try{
  const post=(path:string,json:string,origin=server.origin)=>fetch(server.origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({json}).toString()});
  const config=await post('/config/import',exportConfig(request));assert.equal(config.status,200);assert.match(await config.text(),/18 次/);
  const evidence=await post('/evidence',JSON.stringify(snapshot));assert.equal(evidence.status,200);assert.match(await evidence.text(),/导入证据详情/);
  assert.equal((await post('/evidence',JSON.stringify(snapshot),'null')).status,403);
  assert.equal((await post('/config/import','{"approval":"fake"}')).status,400);
  assert.doesNotMatch(await (await fetch(server.origin+'/evidence')).text(),/导入证据详情/);
 }finally{await server.close();}
});
