import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash,randomUUID } from 'node:crypto';
import { ManagedTools } from '../src/supervisor/managed-tools.ts';
import { managedCatalogRecords } from '../src/supervisor/managed-registry.ts';
import { RuntimeApprovals } from '../src/supervisor/runtime-approvals.ts';
import { RunReceipts,assertNoUnresolvedRuns } from '../src/supervisor/run-receipts.ts';
import { assertManagedCatalogAdmission } from '../src/supervisor/catalog-admission.ts';
import { runManagedOffline } from '../src/supervisor/oci-adapter.ts';
import type { PluginManifest } from '../packages/plugin-sdk/src/index.ts';
const manifest:PluginManifest={apiVersion:1,id:'managed.admission',name:'Admission fixture',version:'1.0.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/run'},capabilities:[],resources:[]};
const approval={pluginId:manifest.id,version:manifest.version,image:'docker.io/library/hello-world@sha256:'+'a'.repeat(64),profile:'offline-tool-v1' as const};
async function pending(store:RunReceipts,id=manifest.id){
 const runId=randomUUID(),name='lifeos-offline-'+createHash('sha256').update(id).digest('hex').slice(0,32)+'-'+runId.slice(0,12);
 await store.locked(root=>store.journal(root,'fixture-daemon').begin({runId,pluginId:id,version:'0.1.0',image:approval.image,name}));
 return runId;
}
test('real approval and receipt stores gate managed enable and run; revoked approval blocks adapter entry',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-admission-')),approvals=new RuntimeApprovals(join(home,'approval')),store=new RunReceipts(join(home,'runs'));
 let calls=0;
 const tools=new ManagedTools(join(home,'managed'),{approvals,preflight:async()=> 'image',run:async()=>{calls++;return {runId:randomUUID(),exitCode:0,stdout:'',stderr:'',cleaned:true};},assertNoUnresolved:id=>store.locked(async root=>assertNoUnresolvedRuns(await store.list(root),id))});
 try{
  const a=await approvals.approve(manifest,approval);
  let installed=await tools.install(manifest,approval);
  const catalog=managedCatalogRecords([installed]);
  assert.equal(assertManagedCatalogAdmission(catalog,installed,a).after[0].eligible,true);
  assert.throws(()=>assertManagedCatalogAdmission(catalog,installed,{...a,manifestHash:'0'.repeat(64)}),/matching active/);
  assert.throws(()=>assertManagedCatalogAdmission(catalog,installed,{...a,approval:{...a.approval,image:'different'}}),/matching active/);
  assert.throws(()=>assertManagedCatalogAdmission([{...catalog[0],revision:'old'}],installed,a),/stale/);
  const id=await pending(store);
  await assert.rejects(tools.setEnabled(manifest.id,true,installed.stateVersion),/unresolved run receipt/);
  assert.equal((await tools.list())[0].enabled,false);
  await store.locked(root=>store.journal(root,'fixture-daemon').finish(id,'cleaned',0));
  installed=await tools.setEnabled(manifest.id,true,installed.stateVersion);
  const second=await pending(store);
  await assert.rejects(tools.run(manifest.id),/unresolved run receipt/);assert.equal(calls,0);
  await store.locked(root=>store.journal(root,'fixture-daemon').finish(second,'cleaned',0));
  await tools.run(manifest.id);assert.equal(calls,1);
  await approvals.revoke(manifest.id);
  await assert.rejects(tools.run(manifest.id),/matching active/);assert.equal(calls,1);
  installed=await tools.setEnabled(manifest.id,false,installed.stateVersion);
  assert.equal(installed.enabled,false);
  await approvals.approve(manifest,approval);
  await assert.rejects(tools.setEnabled(manifest.id,true,installed.stateVersion),/approval changed/);
 }finally{await rm(home,{recursive:true,force:true});}
});
test('actual OCI adapter checks unresolved receipt while holding its execution lock before Docker',{timeout:10000},async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-admission-'));
 const env={LIFEOS_APPROVAL_HOME:join(home,'approval'),LIFEOS_RUNTIME_HOME:join(home,'runs'),LIFEOS_DOCKER_BIN:join(home,'must-not-be-called')};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 Object.assign(process.env,env);
 try{
  const approvals=new RuntimeApprovals(env.LIFEOS_APPROVAL_HOME),store=new RunReceipts(env.LIFEOS_RUNTIME_HOME);
  const a=await approvals.approve(manifest,approval);await pending(store);
  await assert.rejects(runManagedOffline(manifest,approval,a.approvalId),/unresolved run receipt/);
  assert.equal((await store.snapshot()).records.length,1);
  assert.equal((await store.snapshot()).locked,false);
  assert.equal((await approvals.snapshot()).locked,false);
 }finally{
  for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  await rm(home,{recursive:true,force:true});
 }
});
