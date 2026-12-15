import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readdir,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ManagedTools } from '../src/supervisor/managed-tools.ts';
import { managedReceiptKey } from '../src/supervisor/managed-registry.ts';
import { buildCatalog } from '../src/supervisor/unified-catalog.ts';
import { RuntimeApprovals } from '../src/supervisor/runtime-approvals.ts';
import { readManagedSnapshot } from '../src/supervisor/managed-query.ts';
import { assertDaemonBaseline } from '../src/supervisor/daemon-policy.ts';
const manifest={apiVersion:1,id:'managed.worker',name:'Managed worker',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker'},capabilities:[],resources:[]};
const approval={pluginId:manifest.id,version:manifest.version,image:'ghcr.io/example/worker@sha256:'+'a'.repeat(64),profile:'offline-tool-v1'};
const daemon={OSType:'linux',CgroupVersion:'2',MemoryLimit:true,SwapLimit:true,PidsLimit:true,CpuCfsQuota:true,SecurityOptions:['name=seccomp,profile=builtin']};
async function fixture(fn:(f:{tools:ManagedTools;approvals:RuntimeApprovals;home:string;calls:string[];setUnresolved:(v:boolean)=>void})=>Promise<void>){
 const root=await mkdtemp(join(tmpdir(),'lifeos-managed-'));
 const approvals=new RuntimeApprovals(join(root,'approvals')),home=join(root,'tools'),calls:string[]=[];
 let unresolved=false;
 const tools=new ManagedTools(home,{approvals,preflight:async image=>{calls.push('preflight:'+image);return 'sha256:'+'a'.repeat(64);},
  run:async(m,a,id)=>approvals.withApproved(m,a,async r=>{if(r.approvalId!==id)throw Error('managed installation approval changed; reinstall required');calls.push('run');return {runId:'fixture',exitCode:0,stdout:'ok',stderr:'',cleaned:true};}),
  assertNoUnresolved:async()=>{if(unresolved)throw Error('unresolved run receipt');}});
 try{await fn({tools,approvals,home,calls,setUnresolved:v=>{unresolved=v;}});}finally{await rm(root,{recursive:true,force:true});}
}
test('daemon baseline requires Linux cgroup v2, resource controls and default seccomp',()=>{
 assert.doesNotThrow(()=>assertDaemonBaseline(daemon));
 for(const bad of [{OSType:'windows'},{CgroupVersion:'1'},{MemoryLimit:false},{SwapLimit:false},{PidsLimit:false},{CpuCfsQuota:false},{SecurityOptions:[]},{SecurityOptions:['name=seccomp,profile=unconfined']}])assert.throws(()=>assertDaemonBaseline({...daemon,...bad}),/managed tools require/);
});
test('installation requires independent approval and performs image preflight',()=>fixture(async({tools,approvals,calls})=>{
 await assert.rejects(tools.install(manifest,approval),/matching active/);assert.deepEqual(calls,[]);
 const a=await approvals.approve(manifest,approval),r=await tools.install(manifest,approval);
 assert.equal(r.approvalId,a.approvalId);assert.equal(r.enabled,false);assert.deepEqual(calls,['preflight:'+approval.image]);
 await assert.rejects(tools.install(manifest,approval),/already installed/);
 assert.equal((await tools.list()).length,1);
}));
test('managed execution requires enable, exact approval and fresh mutation token',()=>fixture(async({tools,approvals,calls})=>{
 await approvals.approve(manifest,approval);const r=await tools.install(manifest,approval);
 await assert.rejects(tools.run(manifest.id),/disabled/);
 const enabled=await tools.setEnabled(manifest.id,true,r.stateVersion);
 await assert.rejects(tools.setEnabled(manifest.id,false,r.stateVersion),/stale/);
 assert.equal((await tools.run(manifest.id)).exitCode,0);assert.ok(calls.includes('run'));
 await approvals.revoke(manifest.id);await assert.rejects(tools.run(manifest.id),/matching active/);
 const disabled=await tools.setEnabled(manifest.id,false,enabled.stateVersion);assert.equal(disabled.enabled,false);
}));
test('reapproval cannot silently replace installed approval identity',()=>fixture(async({tools,approvals})=>{
 await approvals.approve(manifest,approval);const r=await tools.install(manifest,approval);
 await approvals.revoke(manifest.id);await approvals.approve(manifest,approval);
 await assert.rejects(tools.setEnabled(manifest.id,true,r.stateVersion),/approval changed/);
}));
test('uninstall requires disabled tool and revoked approval; removes registration only',()=>fixture(async({tools,approvals,home})=>{
 await approvals.approve(manifest,approval);let r=await tools.install(manifest,approval);
 r=await tools.setEnabled(manifest.id,true,r.stateVersion);
 await assert.rejects(tools.uninstall(manifest.id,r.stateVersion),/disable/);
 r=await tools.setEnabled(manifest.id,false,r.stateVersion);
 await assert.rejects(tools.uninstall(manifest.id,r.stateVersion),/revoke/);
 await approvals.revoke(manifest.id);
 assert.deepEqual(await tools.uninstall(manifest.id,r.stateVersion),{id:manifest.id,removed:true,sharedImageRetained:true,auditRetained:true});
 assert.deepEqual(await readdir(home),[]);assert.equal((await approvals.list())[0].state,'revoked');
 await assert.rejects(tools.run(manifest.id),/not installed/);
}));
test('unresolved run receipt blocks install, enable, run and removal',()=>fixture(async({tools,approvals,setUnresolved})=>{
 await approvals.approve(manifest,approval);
 setUnresolved(true);await assert.rejects(tools.install(manifest,approval),/unresolved/);
 setUnresolved(false);let r=await tools.install(manifest,approval);
 setUnresolved(true);await assert.rejects(tools.setEnabled(manifest.id,true,r.stateVersion),/unresolved/);
 setUnresolved(false);r=await tools.setEnabled(manifest.id,true,r.stateVersion);
 setUnresolved(true);await assert.rejects(tools.run(manifest.id),/unresolved/);
 r=await tools.setEnabled(manifest.id,false,r.stateVersion);await approvals.revoke(manifest.id);
 await assert.rejects(tools.uninstall(manifest.id,r.stateVersion),/unresolved/);
}));
test('unsupported kind, namespace or dependency is refused before admission',()=>fixture(async({tools})=>{
 for(const m of [{...manifest,id:'demo.worker'},{...manifest,kind:'service'},{...manifest,parent:'managed.parent'},{...manifest,dependencies:[{id:'managed.other',version:'0.1.0'}]}]){
  await assert.rejects(tools.install(m,{...approval,pluginId:m.id}));
 }
}));

test('read-only managed summary shows activation and approval separately without sensitive fields',()=>fixture(async({tools,approvals})=>{
 assert.deepEqual((await tools.snapshot()).records,[]);
 await approvals.approve(manifest,approval);let r=await tools.install(manifest,approval);
 r=await tools.setEnabled(manifest.id,true,r.stateVersion);
 const q=await readManagedSnapshot(tools,approvals);
 assert.equal(q.total,1);assert.equal(q.records[0].enabled,true);assert.equal(q.records[0].approval,'matched');
 assert.deepEqual(Object.keys(q.records[0]).sort(),['approval','enabled','id','name','updatedAt','version']);
 await approvals.revoke(manifest.id);assert.equal((await readManagedSnapshot(tools,approvals)).records[0].approval,'revoked');
 await approvals.approve(manifest,approval);assert.equal((await readManagedSnapshot(tools,approvals)).records[0].approval,'changed');
}));
test('a matching approval ID cannot mask a changed manifest or image in either view or at execution',()=>fixture(async({tools,approvals,home,calls})=>{
 const approved=await approvals.approve(manifest,approval);
 const installed=await tools.install(manifest,approval);
 const enabled=await tools.setEnabled(manifest.id,true,installed.stateVersion);
 const file=join(home,managedReceiptKey(manifest.id)+'.json');
 for(const changed of [
  {...enabled,manifest:{...enabled.manifest,name:'Changed worker'}},
  {...enabled,approval:{...enabled.approval,image:'ghcr.io/example/worker@sha256:'+'b'.repeat(64)}},
 ]){
  // A partial restore can leave a valid record bound to the wrong approval.
  await writeFile(file,JSON.stringify(changed));
  const summary=await readManagedSnapshot(tools,approvals);
  const {records}=await tools.snapshot();
  const catalog=buildCatalog({plugins:[],statuses:[],token:'fixture'},records,[approved],undefined,
   {drainingIds:[],receipts:[],runtimeLocked:false});
  assert.equal(summary.records[0].approval,'changed');
  assert.equal(catalog.entries[0].approval,'changed');
  assert.equal(catalog.entries[0].eligibility,'blocked');
  await assert.rejects(tools.run(manifest.id),/matching active/);
  assert.ok(!calls.includes('run'));
 }
}));
test('static ID collision rejects installation before image preflight',()=>fixture(async({approvals,home})=>{
 await approvals.approve(manifest,approval);
 const tools=new ManagedTools(home,{approvals,preflight:async()=>assert.fail('must not preflight'),run:async()=>assert.fail('must not run'),assertNoUnresolved:async()=>{},assertNoStaticCollision:async()=>{throw Error('existing static plugin ID conflicts');}});
 await assert.rejects(tools.install(manifest,approval),/static plugin ID conflicts/);
 assert.deepEqual(await tools.list(),[]);
}));
