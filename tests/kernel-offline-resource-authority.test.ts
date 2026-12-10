import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
import {ManagedTools} from '../src/supervisor/managed-tools.ts';
import {RuntimeApprovals} from '../src/supervisor/runtime-approvals.ts';
import {managedReceiptKey} from '../src/supervisor/managed-registry.ts';
import {localOfflineResourceAuthority} from '../src/supervisor/kernel-offline-resource-authority.ts';
import {withResourceAccess} from '../src/supervisor/kernel-resource-access.ts';
const m:PluginManifest={apiVersion:1,id:'managed.fixture',name:'Offline fixture',version:'1.0.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/run'},capabilities:[],resources:[]};
const approval={pluginId:m.id,version:m.version,image:'docker.io/library/hello-world@sha256:'+'a'.repeat(64),profile:'offline-tool-v1' as const};
test('actual offline registration and approval never grant database access; stale identity and forged manifest fail closed',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-offline-resource-'));
 try{
  const root=join(home,'static'),peer=join(home,'managed'),approvals=new RuntimeApprovals(join(home,'approvals'));
  const managed=new ManagedTools(peer,{coordinationRoot:root,approvals,preflight:async()=> 'fixture',run:async()=>{throw Error('unexpected run');},assertNoUnresolved:async()=>{}});
  await approvals.approve(m,approval);
  const installed=await managed.install(m,approval);
  const enabled=await managed.setEnabled(m.id,true,installed.stateVersion);
  const principal={subjectId:'fixture-user',pluginId:m.id,installationId:enabled.installationId};
  const authority=localOfflineResourceAuthority(root,peer);
  await authority.withCurrent(principal,'records',async e=>{
   assert.equal(e.installationId,enabled.installationId);
   assert.equal(e.catalog.find(r=>r.manifest.id===m.id)?.revision,enabled.installationId+':'+enabled.stateVersion);
   assert.equal(e.runtimeReady,false);assert.equal(e.grant,undefined);
  });
  await assert.rejects(withResourceAccess(authority,principal,'records','read',async()=>assert.fail()),/lifecycle/);
  await assert.rejects(authority.approve(principal,'records',['read'],Date.now()+60000,enabled.installationId+':'+enabled.stateVersion,m.id+':database:records'),/owned database/);
  await assert.rejects(authority.withCurrent({...principal,installationId:randomUUID()},'records',async()=>assert.fail()),/stale resource installation/);
  await mkdir(join(peer,'.lock'));await assert.rejects(authority.withCurrent(principal,'records',async()=>assert.fail()),/managed catalog peer/);await rm(join(peer,'.lock'),{recursive:true});
  const receipt=join(peer,managedReceiptKey(m.id)+'.json'),original=await readFile(receipt,'utf8');
  await writeFile(receipt,JSON.stringify({...JSON.parse(original),manifest:{...m,capabilities:['data.own'],resources:[{kind:'database',key:'records',retention:'business'}]}}));
  await assert.rejects(authority.withCurrent(principal,'records',async()=>assert.fail()),/offline profile grants no kernel capabilities/);
  await writeFile(receipt,original);
  const disabled=await managed.setEnabled(m.id,false,enabled.stateVersion);
  await authority.withCurrent(principal,'records',async e=>assert.equal(e.catalog.find(r=>r.manifest.id===m.id)?.revision,disabled.installationId+':'+disabled.stateVersion));
  await approvals.revoke(m.id);await managed.uninstall(m.id,disabled.stateVersion);
  await assert.rejects(authority.withCurrent(principal,'records',async()=>assert.fail()),/managed installation not found/);
 }finally{await rm(home,{recursive:true,force:true});}
});
