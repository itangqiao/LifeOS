import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
import {planOfflineRuntime} from '../src/supervisor/runtime-policy.ts';
import {RuntimeApprovals} from '../src/supervisor/runtime-approvals.ts';
import {ManagedTools} from '../src/supervisor/managed-tools.ts';
import {RunReceipts} from '../src/supervisor/run-receipts.ts';
import {executeOffline} from '../src/supervisor/oci-adapter.ts';
const manifest:PluginManifest={apiVersion:1,id:'managed.service-fixture',name:'Service fixture',version:'1.0.0',kind:'service',dependencies:[],entrypoints:{service:'dist/run'},capabilities:[],resources:[{kind:'process',key:'service',retention:'runtime'}]};
const approval={pluginId:manifest.id,version:manifest.version,image:'docker.io/library/memcached@sha256:'+'a'.repeat(64),profile:'offline-service-v1' as const};
test('service profile is separate, bound to managed service and grants no network, database or UI',async()=>{
 const p=planOfflineRuntime(manifest,approval);
 assert.equal(p.profile,'offline-service-v1');assert.ok(p.args.includes('--network=none'));assert.ok(p.args.includes('--read-only'));
 assert.throws(()=>planOfflineRuntime({...manifest,kind:'tool'},approval),/service approval/);
 assert.throws(()=>planOfflineRuntime({...manifest,capabilities:['data.own']},approval),/no kernel capabilities/);
 await assert.rejects(executeOffline(manifest,approval,async()=>assert.fail('Docker must not be invoked')),/bound durable/);
});
test('managed service registration and exact approval preserve installation/state binding',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-service-profile-'));
 try{
  const approvals=new RuntimeApprovals(join(home,'approvals'));
  let received:unknown;
  const tools=new ManagedTools(join(home,'managed'),{coordinationRoot:join(home,'static'),approvals,preflight:async()=> 'fixture',assertNoUnresolved:async()=>{},run:async(_m,_a,_id,binding)=>{received=binding;return {runId:'fixture',exitCode:0,stdout:'',stderr:'',cleaned:true};}});
  const a=await approvals.approve(manifest,approval);
  assert.equal(a.approval.profile,'offline-service-v1');
  await assert.rejects(approvals.withApproved(manifest,{...approval,profile:'offline-tool-v1'},async()=>assert.fail()),/matching active/);
  const installed=await tools.install(manifest,approval);
  const enabled=await tools.setEnabled(manifest.id,true,installed.stateVersion);
  await tools.run(manifest.id);
  assert.deepEqual(received,{installationId:enabled.installationId,stateVersion:enabled.stateVersion});
  assert.equal((await tools.list())[0].approval.profile,'offline-service-v1');
  await assert.rejects(tools.install({...manifest,id:'managed.other'},{...approval,pluginId:'managed.other',profile:'offline-tool-v1'}),/managed profile/);
 }finally{await rm(home,{recursive:true,force:true});}
});
test('durable service receipts retain immutable installation evidence through cleanup',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-service-receipt-'));
 try{
  const store=new RunReceipts(home),runId=randomUUID(),name='lifeos-offline-'+createHash('sha256').update(manifest.id).digest('hex').slice(0,32)+'-'+runId.slice(0,12);
  const serviceBinding={installationId:randomUUID(),stateVersion:randomUUID(),manifestHash:'a'.repeat(64),imageId:'sha256:'+'b'.repeat(64)};
  const record={runId,pluginId:manifest.id,version:manifest.version,image:approval.image,name,approvalId:randomUUID(),serviceBinding};
  await store.locked(async root=>{
   await assert.rejects(store.journal(root,'fixture').begin({...record,serviceBinding:{...serviceBinding,stateVersion:'invalid'}}),/invalid service run binding/);
   await store.journal(root,'fixture').begin(record);
   await store.journal(root,'fixture').finish(runId,'cleaned',0);
  });
  assert.deepEqual((await new RunReceipts(home).readCurrent(runId)).serviceBinding,serviceBinding);
 }finally{await rm(home,{recursive:true,force:true});}
});
