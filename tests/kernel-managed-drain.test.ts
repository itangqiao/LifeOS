import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID,createHash } from 'node:crypto';
import { ManagedTools } from '../src/supervisor/managed-tools.ts';
import { RuntimeApprovals } from '../src/supervisor/runtime-approvals.ts';
import { RunReceipts,assertNoUnresolvedRuns } from '../src/supervisor/run-receipts.ts';
import type { PluginManifest } from '../packages/plugin-sdk/src/index.ts';

const manifest:PluginManifest={apiVersion:1,id:'managed.drain',name:'Drain fixture',version:'1.0.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/run'},capabilities:[],resources:[]};
const approval={pluginId:manifest.id,version:manifest.version,image:'docker.io/library/hello-world@sha256:'+'a'.repeat(64),profile:'offline-tool-v1' as const};
const id=manifest.id;
test('drain request persists while a run holds writer lock and blocks future execution until confirmed', {timeout:15000},async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-drain-')),root=join(home,'managed'),approvals=new RuntimeApprovals(join(home,'approval')),store=new RunReceipts(join(home,'runs'));
 let entered!:()=>void,release!:()=>void,calls=0,active:Promise<unknown>|undefined;
 const started=new Promise<void>(r=>{entered=r;}),gate=new Promise<void>(r=>{release=r;});
 const deps={coordinationRoot:join(home,'static'),approvals,observeRuns:()=>store.snapshot(),preflight:async()=> 'image',run:async()=>{calls++;entered();await gate;return {runId:randomUUID(),exitCode:0,stdout:'',stderr:'',cleaned:true as const};},assertNoUnresolved:(pluginId:string)=>store.locked(async path=>assertNoUnresolvedRuns(await store.list(path),pluginId))};
 const tools=new ManagedTools(root,deps);
 try{
  await approvals.approve(manifest,approval);
  let record=await tools.install(manifest,approval);
  record=await tools.setEnabled(id,true,record.stateVersion);
  const token=record.stateVersion;
  active=tools.run(id);void active.catch(()=>{});
  await Promise.race([started,active.then(()=>{throw Error('run exited early');})]);
  const restarted=new ManagedTools(root,deps);
  assert.deepEqual(await restarted.requestDrain(id,token),{id,stateVersion:token,requested:true,stopped:false});
  const activeStatus=await restarted.drainStatus(id);
  assert.equal(activeStatus.requested,true);assert.equal(activeStatus.managedLocked,true);
  assert.equal(activeStatus.receiptObservation,'clear');assert.equal(activeStatus.advisory,true);
  await assert.rejects(restarted.finishDrain(id,token),/catalog write coordination/);
  release();await active;active=undefined;
  assert.equal((await restarted.drainStatus(id)).requested,true);
  await assert.rejects(restarted.run(id),/drain requested/);
  await assert.rejects(restarted.setEnabled(id,true,token),/drain requested/);
  assert.equal(calls,1);
  const runId=randomUUID(),name='lifeos-offline-'+createHash('sha256').update(id).digest('hex').slice(0,32)+'-'+runId.slice(0,12);
  await store.locked(path=>store.journal(path,'fixture-daemon').begin({runId,pluginId:id,version:manifest.version,image:approval.image,name}));
  await assert.rejects(restarted.finishDrain(id,token),/unresolved run receipt/);
  const pendingStatus=await restarted.drainStatus(id);
  assert.equal(pendingStatus.requested,true);assert.equal(pendingStatus.receiptObservation,'unresolved');
  assert.deepEqual(pendingStatus.unresolvedRuns,[{runId,version:manifest.version,state:'pending'}]);
  await store.locked(async()=>{const s=await restarted.drainStatus(id);assert.equal(s.receiptObservation,'busy');assert.equal(s.runtimeLocked,true);});
  await store.locked(path=>store.journal(path,'fixture-daemon').finish(runId,'cleaned',0));
  const done=await restarted.finishDrain(id,token);
  assert.equal(done.receiptsClear,true);assert.equal(done.record.enabled,false);
  assert.equal((await restarted.drainStatus(id)).requested,false);
  await assert.rejects(restarted.run(id),/disabled/);
  const enabled=await restarted.setEnabled(id,true,done.record.stateVersion);
  assert.notEqual(enabled.stateVersion,token);
  await assert.rejects(restarted.requestDrain(id,token),/stale/);
  assert.equal((await restarted.drainStatus(id)).requested,false);
 }finally{release();if(active)await active.catch(()=>{});await rm(home,{recursive:true,force:true});}
});
test('legacy disable can supersede drain without falsely confirming cleanup',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-drain-')),root=join(home,'managed'),approvals=new RuntimeApprovals(join(home,'approval'));
 let unresolved=false;
 const tools=new ManagedTools(root,{approvals,preflight:async()=> 'image',run:async()=>{throw Error('unexpected run');},assertNoUnresolved:async()=>{if(unresolved)throw Error('unresolved run receipt');}});
 try{
  await approvals.approve(manifest,approval);
  let record=await tools.install(manifest,approval);
  record=await tools.setEnabled(id,true,record.stateVersion);
  await tools.requestDrain(id,record.stateVersion);
  const noObserver=await tools.drainStatus(id);assert.equal(noObserver.receiptObservation,'unavailable');assert.equal(noObserver.runtimeLocked,null);
  unresolved=true;
  const disabled=await tools.setEnabled(id,false,record.stateVersion);
  assert.equal(disabled.enabled,false);
  await assert.rejects(tools.finishDrain(id,record.stateVersion),/stale/);
  await assert.rejects(tools.setEnabled(id,true,disabled.stateVersion),/unresolved/);
 }finally{await rm(home,{recursive:true,force:true});}
});
