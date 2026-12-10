import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {RuntimeApprovals} from '../src/supervisor/runtime-approvals.ts';
import {RunReceipts} from '../src/supervisor/run-receipts.ts';
import {ManagedTools} from '../src/supervisor/managed-tools.ts';
import {executeResidentService} from '../src/supervisor/oci-adapter.ts';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
const manifest:PluginManifest={apiVersion:1,id:'managed.resident-fixture',name:'Resident fixture',version:'1.0.0',kind:'service',dependencies:[],entrypoints:{service:'dist/run'},capabilities:[],resources:[]};
const approval={pluginId:manifest.id,version:manifest.version,image:'docker.io/library/memcached@sha256:'+'a'.repeat(64),profile:'offline-service-v1' as const};
test('resident service uses durable binding and prevents revoke until verified cleanup',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-resident-'));
 try{
  const runtime=join(home,'runtime'),a=new RuntimeApprovals(join(home,'approvals'),runtime),store=new RunReceipts(runtime);
  const approved=await a.approve(manifest,approval),runId=randomUUID();
  const binding={installationId:randomUUID(),stateVersion:randomUUID(),manifestHash:'a'.repeat(64),imageId:'sha256:'+'b'.repeat(64)};
  const record={runId,pluginId:manifest.id,version:manifest.version,image:approval.image,name:'lifeos-offline-'+createHash('sha256').update(manifest.id).digest('hex').slice(0,32)+'-'+runId.slice(0,12),approvalId:approved.approvalId};
  await store.locked(async root=>{
   await assert.rejects(store.journal(root,'fixture').begin({...record,resident:true}),/invalid resident/);
   await store.journal(root,'fixture').begin({...record,resident:true,serviceBinding:binding});
  });
  await assert.rejects(a.revoke(manifest.id),/unresolved run receipt/);
  await store.locked(root=>store.journal(root,'fixture').finish(runId,'cleaned',0));
  assert.equal((await a.revoke(manifest.id)).state,'revoked');
 }finally{await rm(home,{recursive:true,force:true});}
});
test('resident start rejects stale revision, disabled service and missing adapter before invoking Docker',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-resident-'));
 try{
  const approvals=new RuntimeApprovals(join(home,'approval'));
  let calls=0;
  const tools=new ManagedTools(join(home,'managed'),{coordinationRoot:join(home,'static'),approvals,preflight:async()=> 'fixture',assertNoUnresolved:async()=>{},run:async()=>{throw Error('unexpected attached run');},startService:async(_m,_a,_id,b)=>{calls++;assert.match(b.installationId,/^[a-f0-9-]{36}$/);return {runId:'fixture',containerId:'fixture',mode:'resident',running:true,cleaned:false};}});
  await approvals.approve(manifest,approval);const installed=await tools.install(manifest,approval);
  await assert.rejects(tools.startService(manifest.id,installed.stateVersion),/disabled/);
  const enabled=await tools.setEnabled(manifest.id,true,installed.stateVersion);
  await assert.rejects(tools.startService(manifest.id,installed.stateVersion),/stale/);
  assert.equal((await tools.startService(manifest.id,enabled.stateVersion)).mode,'resident');
  await tools.requestDrain(manifest.id,enabled.stateVersion);
  await assert.rejects(tools.startService(manifest.id,enabled.stateVersion),/drain requested/);
  assert.equal(calls,1);
 }finally{await rm(home,{recursive:true,force:true});}
});
test('tool profile cannot start a detached resident service',async()=>{
 const m={...manifest,kind:'tool'};
 await assert.rejects(executeResidentService(m,{...approval,profile:'offline-tool-v1'},async()=>assert.fail('unexpected Docker'),{begin:async()=>assert.fail(),finish:async()=>assert.fail()},randomUUID(),{installationId:randomUUID(),stateVersion:randomUUID()}),/resident start requires/);
});
