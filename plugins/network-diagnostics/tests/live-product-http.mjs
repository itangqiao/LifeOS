import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../../../src/supervisor/filesystem.ts';

const origin='http://127.0.0.1:43127', endpoint=origin+'/api/network-task';
const root=process.env.LIFEOS_PLUGIN_HOME;
if(!root||!process.argv[2])throw Error('isolated fixture package and store required');
const manager=new FilesystemSupervisor(root),plugin='network.diagnostics';
await manager.install(await readFile(process.argv[2]));
await manager.setEnabled(plugin,true,(await manager.status()).token);
const post=(body,requestOrigin=origin)=>fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Origin:requestOrigin},body:JSON.stringify(body),signal:AbortSignal.timeout(180000)});
const get=id=>fetch(endpoint+'?id='+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(10000)});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function run(request,stages){
 const p=await post({action:'preview',request});assert.equal(p.status,201,'preview HTTP status');
 const row=await p.json(),id=row.id;
 assert.equal(row.state,'preview');assert.equal(JSON.stringify(row.request),JSON.stringify(request));
 assert.equal(row.events.length,0);
 const wrong=await post({action:'run',id,confirm:'wrong'});assert.equal(wrong.status,400);
 const execute=post({action:'run',id,confirm:id});
 let response;
 try{
  // Observe the same real receipt while the server performs the fixed task.
  for(let i=0;i<3;i++){await delay(100);const q=await get(id);if(q.ok){const receipt=await q.json();assert.equal(receipt.id,id);assert.ok(['preview','running','completed','partial','failed','unconfirmed'].includes(receipt.state));}}
 }finally{response=await execute;}
 assert.equal(response.status,200,'run HTTP status');
 const done=await response.json();assert.equal(done.id,id);assert.equal(done.state,'completed','collector return status');
 const q=await get(id);assert.equal(q.status,200,'receipt HTTP status');assert.match(q.headers.get('cache-control')??'',/no-store/);
 const receipt=await q.json();assert.equal(receipt.state,'completed');assert.equal(receipt.result?.state,'completed');
 assert.equal(receipt.events.map(e=>e.stage+':'+e.state).join(','),stages.flatMap(s=>[s+':running',s+':completed']).join(','));
 const report=receipt.result?.report;
 assert.ok(report&&report.platform!=='offline fixture'&&report.platform!=='fixture','production collector result required');
 assert.ok(Number.isFinite(Date.parse(report.checkedAt)),'actual collection timestamp required');
 assert.ok(report.interfaces.length>0,'actual runner interfaces required');
 assert.equal(report.families.map(f=>f.family).sort().join(','),'4,6');
 assert.equal((await stat(join(root,'.kernel-network',id+'.json'))).mode&0o077,0,'private receipt permission');
 const replay=await post({action:'run',id,confirm:id});assert.equal(replay.status,409,'replayed run rejected');
 const families=report.families.map(f=>({family:f.family,dns:f.dns.status,tls:f.tls.status,gateway:f.gateway.status}));
 const summary={kind:request.kind,interfaces:report.interfaces.length,dnsServers:report.dnsServers.length,families,egress:report.quality?.map(x=>({path:x.label,status:x.result.status}))??[],routes:report.traces?.map(t=>({tool:t.tool,status:t.result.status,hops:t.result.status==='ok'?t.result.value.hops.length:0,destination:t.result.status==='ok'?t.result.value.destination:'unconfirmed'}))??[]};
 console.log('Live runner evidence (redacted): '+JSON.stringify(summary));
 return {id,report,summary};
}
assert.equal((await post({action:'preview',request:{kind:'basic'}},'https://example.com')).status,403,'cross-origin rejected');
assert.equal((await post({action:'preview',request:{kind:'basic',url:'https://example.com'}})).status,400,'arbitrary target rejected');
const basic=await run({kind:'basic'},['local','egress']);
const route=await run({kind:'route',tool:'mtr',family:4,remote:false,asn:false},['local','egress','trace','asn']);
await manager.setEnabled(plugin,false,(await manager.status()).token);
for(const id of [basic.id,route.id])assert.ok(!(await get(id)).ok,'disabled receipt inaccessible');
assert.ok(!(await post({action:'preview',request:{kind:'basic'}})).ok,'disabled preview blocked');
console.log('Live HTTP confirmation, receipt, replay and lifecycle gates passed');
assert.ok(basic.report.families.some(f=>f.tls.status==='ok'),'runner actual TLS success required');
assert.ok(route.summary.routes.some(t=>t.status==='ok'&&t.hops>0),'runner actual MTR hop evidence required');
