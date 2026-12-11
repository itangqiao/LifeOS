import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,stat,readFile,symlink,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {previewNetworkTask,runNetworkTask,observeNetworkTask,cancelNetworkTask} from '../src/supervisor/kernel-network-task.ts';
import {buildNetworkPackage} from '../plugins/network-diagnostics/src/report.ts';
import type {ProductCollectors} from '../plugins/network-diagnostics/src/product-probe.ts';
import type {NetworkReport} from '../plugins/network-diagnostics/src/diagnostics.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/network-diagnostics/manifest.json',import.meta.url),'utf8'));
const unavailable={status:'unavailable',reason:'FIXTURE',elapsedMs:0} as const;
const report=():NetworkReport=>({checkedAt:'2026-01-01T00:00:00.000Z',platform:'fixture',target:'www.cloudflare.com',interfaces:[],dnsServers:[],comparisonServer:null,families:[],proxyVariables:[],proxy:{connect:unavailable,tls:unavailable}});
const deps=():ProductCollectors=>({local:async()=>report(),egress:async()=>[],samples:async()=>[],trace:async()=>[],remote:async()=>{throw Error('unexpected');},asn:async()=>({checkedAt:'2026-01-01T00:00:00.000Z',lookupEnabled:false,eligible:0,queried:0,lookups:[],paths:[]})});
async function fixture(root:string){
 const s=new FilesystemSupervisor(root);
 await s.install(Buffer.from(JSON.stringify(buildNetworkPackage(report(),manifest))));
 await s.setEnabled(manifest.id,true,(await s.status()).token);
 return s;
}
test('fixed network preview, actual stage admission, private receipt and replay refusal',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-network-'));
 try{
  await assert.rejects(previewNetworkTask(root,{kind:'basic',url:'https://example.com'}));
  await assert.rejects(previewNetworkTask(root,{kind:'basic'}),/enabled network installation/);
  await fixture(root);const p=await previewNetworkTask(root,{kind:'basic'}),d=deps();
  let calls=0;d.local=async()=>{calls++;const active=await observeNetworkTask(root,p.id);assert.equal(active.state,'running');assert.equal(active.events[0]?.stage,'local');return report();};
  const done=await runNetworkTask(root,p.id,d);
  assert.equal(done.state,'completed');assert.equal(calls,1);
  const result=await observeNetworkTask(root,p.id);assert.equal(result.result?.report?.platform,'fixture');
  assert.equal(result.events.length,4);
  assert.equal((await stat(join(root,'.kernel-network',p.id+'.json'))).mode&0o077,0);
  assert.equal((await stat(join(root,'.kernel-network'))).mode&0o077,0);
  await assert.rejects(runNetworkTask(root,p.id,d),/consumed or expired/);
  assert.equal(calls,1);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('cancellation blocks later collectors and raw result publication',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-network-'));
 try{
  await fixture(root);const p=await previewNetworkTask(root,{kind:'basic'}),d=deps();let egress=0;
  d.local=async()=>{await cancelNetworkTask(root,p.id);return report();};d.egress=async()=>{egress++;return [];};
  const done=await runNetworkTask(root,p.id,d);assert.equal(done.state,'cancelled');assert.equal(egress,0);
  assert.equal((await observeNetworkTask(root,p.id)).result,undefined);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('disable and re-enable invalidate preview and result access; no subsequent probe',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-network-'));
 try{
  const s=await fixture(root),stale=await previewNetworkTask(root,{kind:'basic'});
  await s.setEnabled(manifest.id,false,(await s.status()).token);
  await assert.rejects(observeNetworkTask(root,stale.id));
  await s.setEnabled(manifest.id,true,(await s.status()).token);
  await assert.rejects(runNetworkTask(root,stale.id,deps()),/stale network installation/);
  const p=await previewNetworkTask(root,{kind:'basic'}),d=deps();let egress=0;
  d.local=async()=>{await s.setEnabled(manifest.id,false,(await s.status()).token);return report();};d.egress=async()=>{egress++;return [];};
  assert.equal((await runNetworkTask(root,p.id,d)).state,'unconfirmed');assert.equal(egress,0);
  await assert.rejects(observeNetworkTask(root,p.id));
  const disk=JSON.parse(await readFile(join(root,'.kernel-network',p.id+'.json'),'utf8'));assert.equal(disk.result,undefined);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('single active run and stale lock fail closed; symlink receipts refused',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-network-'));
 try{
  await fixture(root);const p=await previewNetworkTask(root,{kind:'basic'}),q=await previewNetworkTask(root,{kind:'basic'}),d=deps();
  d.local=async()=>{await assert.rejects(runNetworkTask(root,q.id,deps()));return report();};
  assert.equal((await runNetworkTask(root,p.id,d)).state,'completed');
  const dir=join(root,'.kernel-network');await mkdir(join(dir,'.run-lock'),{mode:0o700});
  await assert.rejects(runNetworkTask(root,q.id,deps()));
  const path=join(dir,q.id+'.json');await rm(path);await symlink(join(dir,p.id+'.json'),path);
  await assert.rejects(observeNetworkTask(root,q.id));
 }finally{await rm(root,{recursive:true,force:true});}
});
