import assert from 'node:assert/strict';
import { spawn,execFileSync } from 'node:child_process';
import { rm,lstat,rmdir } from 'node:fs/promises';
import { FilesystemSupervisor,type UninstallPlan } from '../src/supervisor/filesystem.ts';
import { CATALOG_WRITE_LOCK_NAME } from '../src/supervisor/catalog-write-lock.ts';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { RunReceipts } from '../src/supervisor/run-receipts.ts';
import { localManagedTools } from '../src/supervisor/managed-tools.ts';
import { localApprovals } from '../src/supervisor/runtime-approvals.ts';
import { stopLocalRun,recoverLocalRun,observeLocalServiceRun,stopLocalResidentService,probeLocalResidentService } from '../src/supervisor/oci-adapter.ts';
const image=process.argv[2],home=process.env.LIFEOS_RUNTIME_HOME,approvalHome=process.env.LIFEOS_APPROVAL_HOME,managedHome=process.env.LIFEOS_MANAGED_HOME;
if(process.env.GITHUB_ACTIONS!=='true'||!image||!home||!approvalHome||!managedHome)throw Error('isolated CI fixture only');
const staticHome=process.env.LIFEOS_PLUGIN_HOME;
if(!staticHome)throw Error('isolated static store required');
const catalogLock=join(staticHome,CATALOG_WRITE_LOCK_NAME);
const docker=process.env.LIFEOS_DOCKER_BIN??'/usr/bin/docker',store=new RunReceipts(home);
const call=(...args:string[])=>execFileSync(docker,args,{encoding:'utf8',timeout:10000}).trim();
for(const scenario of ['stop','crash','managed-stop','managed-crash','managed-service']){
 const crash=scenario.endsWith('crash'),managed=scenario.startsWith('managed-'),service=scenario==='managed-service';
 const pluginId=service?'managed.ci-service':managed?(crash?'managed.ci-crash':'managed.ci-stop'):crash?'ci.active-crash':'ci.active-stop';
 const parentId='ci.oci-parent';
 const staticStore:FilesystemSupervisor=new FilesystemSupervisor(staticHome);
 if(managed){
  await staticStore.install(Buffer.from(JSON.stringify({format:1,manifest:{apiVersion:1,id:parentId,name:'OCI parent fixture',version:'0.1.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[]},files:[]})));
  await staticStore.setEnabled(parentId,true,(await staticStore.status()).token);
 }
 const manifest={...(managed?{parent:parentId}:{}),apiVersion:1,id:pluginId,name:'Active OCI fixture',version:'0.1.0',kind:service?'service':'tool',dependencies:[],entrypoints:{service:'dist/worker'},capabilities:[],resources:[]};
 const approval={pluginId,version:manifest.version,image,profile:service?'offline-service-v1':'offline-tool-v1'};
 await localApprovals().approve(manifest,approval);
 const tools=localManagedTools();
 let registered=managed?await tools.install(manifest,approval):undefined;
 if(registered)registered=await tools.setEnabled(pluginId,true,registered.stateVersion);
 const child=spawn(process.execPath,['--experimental-strip-types','scripts/plugin-oci-active-worker.ts',image,pluginId],{detached:true,stdio:['ignore','inherit','inherit']});
 const ended=new Promise<{code:number|null;signal:NodeJS.Signals|null}>((resolve,reject)=>{child.once('error',reject);child.once('exit',(code,signal)=>resolve({code,signal}));});
 let runId='',container='';
 try{
  const deadline=Date.now()+20000;
  while(Date.now()<deadline){
   if(child.exitCode!==null||child.signalCode!==null)throw Error('worker exited before running observation');
   const r=(await store.snapshot()).records.find(r=>r.pluginId===pluginId&&r.state==='pending');
   if(r){
    runId=r.runId;container=call('ps','-q','--no-trunc','--filter','label=lifeos.run='+runId);
    if(container)break;
   }
   await delay(150);
  }
  assert.match(container,/^[a-f0-9]{64}$/);
  assert.ok(runId);
  assert.equal(call('inspect','--format','{{.State.Running}}',container),'true');
  if(service){const live=await observeLocalServiceRun(runId);assert.equal(live.running,true);assert.equal(live.installationId,registered!.installationId);assert.equal(live.stateVersion,registered!.stateVersion);assert.equal('containerId' in live?live.containerId:undefined,container);}
  if(registered){
   await assert.rejects(staticStore.setEnabled(parentId,false,(await staticStore.status()).token),/catalog write coordination/);
   // Real operator CLI request while the worker holds all lifecycle locks.
   const raw=execFileSync(process.execPath,['--experimental-strip-types','scripts/plugin-managed.ts','request-drain',pluginId,registered.stateVersion,'--confirm-local-drain'],{encoding:'utf8',timeout:10000});
   assert.deepEqual(JSON.parse(raw),{id:pluginId,stateVersion:registered.stateVersion,requested:true,stopped:false});
   const status=await localManagedTools().drainStatus(pluginId);
   assert.equal(status.requested,true);assert.equal(status.managedLocked,true);assert.equal(status.runtimeLocked,true);
   assert.equal(status.receiptObservation,'busy');
   assert.ok(status.unresolvedRuns.some(r=>r.runId===runId&&r.state==='pending'));
   if(service)assert.equal((await observeLocalServiceRun(runId)).running,false);
   await assert.rejects(tools.finishDrain(pluginId,registered.stateVersion),/catalog write coordination/);
  }
  if(crash){
   // Kill the actual experiment process group, including the attached Docker CLI.
   assert.ok(child.pid);process.kill(-child.pid,'SIGKILL');assert.equal((await ended).signal,'SIGKILL');
   assert.equal((await store.readCurrent(runId)).state,'pending');
   assert.equal(call('inspect','--format','{{.State.Running}}',container),'true');
   if(registered){
    const status=await localManagedTools().drainStatus(pluginId);
    assert.equal(status.requested,true);
    assert.ok(status.unresolvedRuns.some(r=>r.runId===runId));
    await assert.rejects(tools.finishDrain(pluginId,registered.stateVersion),/catalog write coordination/);
   }
   for(const dir of [home,approvalHome,...(managed?[managedHome]:[])]){
    const lock=join(dir,'.lock');assert.ok((await lstat(lock)).isDirectory());
    // The isolated test knows its only writer has exited.
    await rm(lock,{recursive:true});
   }
   if(managed){
    assert.ok((await lstat(catalogLock)).isDirectory());
    await assert.rejects(tools.setEnabled(pluginId,false,registered!.stateVersion),/catalog write coordination/);
   }
   const recovery=await recoverLocalRun(runId);
   assert.equal(recovery.currentlyAbsent,true);assert.equal(recovery.state,'cleaned');assert.equal(recovery.observation,'removed');
   const receipt=await store.readCurrent(runId);assert.equal(receipt.state,'cleaned');assert.equal(receipt.cleanupEvidence?.source,'recovery');assert.equal(receipt.cleanupEvidence?.containerId,container);assert.equal(receipt.exitCode,undefined);
   // Only this isolated fixture knows the owner exited and recovery completed.
   if(managed)await rmdir(catalogLock);
  }else{
   const stopped=await stopLocalRun(runId);
   assert.equal(stopped.stopRequested,true);assert.ok(['exited','absent'].includes(stopped.observed));
   assert.equal((await ended).code,0);
   const receipt=await store.readCurrent(runId);
   assert.equal(receipt.state,'cleaned');assert.ok(Number.isInteger(receipt.exitCode));
  }
  assert.equal(call('ps','-aq','--filter','label=lifeos.run='+runId),'');
  if(service){assert.equal((await observeLocalServiceRun(runId)).running,false);assert.equal((await store.readCurrent(runId)).serviceBinding?.installationId,registered!.installationId);console.log('OCI bound offline service liveness, drain and cleanup passed');}
  if(registered){
   const status=await localManagedTools().drainStatus(pluginId);
   assert.equal(status.requested,true);assert.equal(status.receiptObservation,'clear');
   assert.equal(status.managedLocked,false);assert.equal(status.runtimeLocked,false);
   await assert.rejects(tools.run(pluginId),/drain requested/);
   const removal:UninstallPlan=await staticStore.plan(parentId);assert.ok(removal.blockers.includes(pluginId));
   await assert.rejects(staticStore.uninstall(parentId,{token:removal.token,data:'keep'}),/dependent plugins block uninstall/);
   await staticStore.setEnabled(parentId,false,(await staticStore.status()).token);
   assert.equal((await tools.list())[0].enabled,true);
   const finalized=await localManagedTools().finishDrain(pluginId,registered.stateVersion);
   assert.equal(finalized.receiptsClear,true);registered=finalized.record;
   assert.equal(registered.enabled,false);
   assert.equal((await tools.drainStatus(pluginId)).requested,false);
   await assert.rejects(tools.run(pluginId),/disabled/);
   console.log('OCI managed '+scenario+' drain finalization passed');
  }
  await localApprovals().revoke(pluginId);
  if(registered){assert.equal((await tools.uninstall(pluginId,registered.stateVersion)).removed,true);assert.deepEqual(await tools.list(),[]);const plan=await staticStore.plan(parentId);await staticStore.uninstall(parentId,{token:plan.token,data:'keep'});console.log('OCI managed '+scenario+' and mixed parent uninstall passed');}
  console.log(crash?'OCI actual execution interruption and running orphan recovery passed':'OCI active stop and writer cleanup passed');
 }finally{
  if(child.exitCode===null&&child.signalCode===null&&child.pid){process.kill(-child.pid,'SIGKILL');await ended;}
  if(runId&&container&&call('ps','-aq','--no-trunc','--filter','label=lifeos.run='+runId)===container)call('rm','-f',container);
 }
}

{
// Detached start is a separate real CLI process which exits while the
// container survives. The catalog/approval/runtime locks must be released.
const pluginId='managed.ci-resident',parentId='ci.resident-parent',s=new FilesystemSupervisor(staticHome),tools=localManagedTools();
const parent={apiVersion:1,id:parentId,name:'Resident parent',version:'1.0.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[]};
await s.install(Buffer.from(JSON.stringify({format:1,manifest:parent,files:[]})));
await s.setEnabled(parentId,true,(await s.status()).token);
const manifest={...parent,id:pluginId,parent:parentId,name:'Resident fixture',kind:'service',entrypoints:{service:'dist/worker'}};
const approval={pluginId,version:manifest.version,image,profile:'offline-service-v1'};
await localApprovals().approve(manifest,approval);
const installed=await tools.install(manifest,approval);
const enabled=await tools.setEnabled(pluginId,true,installed.stateVersion);
let runId='',container='';
try{
 const raw=execFileSync(process.execPath,['--experimental-strip-types','scripts/plugin-managed.ts','start-service',pluginId,enabled.stateVersion,'--confirm-local-start'],{encoding:'utf8',timeout:30000});
 const started=JSON.parse(raw);runId=started.runId;container=started.containerId;
 assert.equal(started.mode,'resident');assert.equal(started.cleaned,false);
 assert.equal(call('inspect','--format','{{.State.Running}}',container),'true');
 assert.equal((await store.readCurrent(runId)).resident,true);
 assert.equal((await observeLocalServiceRun(runId)).running,true);
 assert.equal((await tools.snapshot()).locked,false);assert.equal((await store.snapshot()).locked,false);
 assert.equal((await localApprovals().snapshot()).locked,false);
 await assert.rejects(lstat(catalogLock),{code:'ENOENT'});
 await assert.rejects(probeLocalResidentService(runId,installed.stateVersion),/stale service runtime revision/);
 let protocol:Awaited<ReturnType<typeof probeLocalResidentService>>|undefined;
 const deadline=Date.now()+10000;
 while(Date.now()<deadline){
  try{protocol=await probeLocalResidentService(runId,enabled.stateVersion);break;}
  catch(e){if(!(e instanceof Error)||e.message!=='service protocol probe failed')throw e;await delay(150);}
 }
 assert.ok(protocol);assert.equal(protocol.adapter,'memcached-version-v1');assert.match(protocol.version,/^\d+\.\d+/);
 assert.equal(protocol.installationId,enabled.installationId);
 const cliProbe=JSON.parse(execFileSync(process.execPath,['--experimental-strip-types','scripts/plugin-runtime-experiment.ts','probe-service',runId,enabled.stateVersion,'--confirm-local-probe'],{encoding:'utf8',timeout:30000}));
 assert.equal(cliProbe.version,protocol.version);
 await assert.rejects(stopLocalRun(runId),/resident service requires stop-service/);
 // Independent catalog mutation succeeds while resident service lives.
 const unrelated={...parent,id:'ci.resident-unrelated'};
 await s.install(Buffer.from(JSON.stringify({format:1,manifest:unrelated,files:[]})));
 const other=await s.plan(unrelated.id);await s.uninstall(unrelated.id,{token:other.token,data:'keep'});
 await assert.rejects(tools.startService(pluginId,enabled.stateVersion),/unresolved run receipt/);
 await assert.rejects(tools.setEnabled(pluginId,false,enabled.stateVersion),/unresolved run receipt/);
 await assert.rejects(localApprovals().revoke(pluginId),/unresolved run receipt/);
 await assert.rejects(s.setEnabled(parentId,false,(await s.status()).token),/unresolved run receipt/);
 await tools.requestDrain(pluginId,enabled.stateVersion);
 await assert.rejects(probeLocalResidentService(runId,enabled.stateVersion),/drain requested/);
 assert.equal((await observeLocalServiceRun(runId)).running,false);
 assert.equal(call('inspect','--format','{{.State.Running}}',container),'true');
 await assert.rejects(tools.finishDrain(pluginId,enabled.stateVersion),/unresolved run receipt/);
 const stopped=JSON.parse(execFileSync(process.execPath,['--experimental-strip-types','scripts/plugin-runtime-experiment.ts','stop-service',runId,'--confirm-local-stop'],{encoding:'utf8',timeout:30000}));
 assert.equal(stopped.state,'cleaned');assert.equal(call('ps','-aq','--filter','label=lifeos.run='+runId),'');
 assert.equal((await stopLocalResidentService(runId)).alreadyCleaned,true);
 await assert.rejects(probeLocalResidentService(runId,enabled.stateVersion),/pending resident service receipt required/);
 console.log('OCI resident fixed protocol exchange and scoped lifecycle admission verified');
 const disabled=await tools.finishDrain(pluginId,enabled.stateVersion);
 await localApprovals().revoke(pluginId);await tools.uninstall(pluginId,disabled.record.stateVersion);
 const plan=await s.plan(parentId);await s.uninstall(parentId,{token:plan.token,data:'keep'});
 console.log('OCI resident launcher exit, independent mutation, duplicate/disable/revoke blockers and CLI stop cleanup verified');
}finally{
 if(runId&&container&&call('ps','-aq','--no-trunc','--filter','label=lifeos.run='+runId)===container)call('rm','-f',container);
}
}
