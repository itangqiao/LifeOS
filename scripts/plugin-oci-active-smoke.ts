import assert from 'node:assert/strict';
import { spawn,execFileSync } from 'node:child_process';
import { rm,lstat,rmdir } from 'node:fs/promises';
import { CATALOG_WRITE_LOCK_NAME } from '../src/supervisor/catalog-write-lock.ts';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { RunReceipts } from '../src/supervisor/run-receipts.ts';
import { localManagedTools } from '../src/supervisor/managed-tools.ts';
import { localApprovals } from '../src/supervisor/runtime-approvals.ts';
import { stopLocalRun,recoverLocalRun } from '../src/supervisor/oci-adapter.ts';
const image=process.argv[2],home=process.env.LIFEOS_RUNTIME_HOME,approvalHome=process.env.LIFEOS_APPROVAL_HOME,managedHome=process.env.LIFEOS_MANAGED_HOME;
if(process.env.GITHUB_ACTIONS!=='true'||!image||!home||!approvalHome||!managedHome)throw Error('isolated CI fixture only');
const staticHome=process.env.LIFEOS_PLUGIN_HOME;
if(!staticHome)throw Error('isolated static store required');
const catalogLock=join(staticHome,CATALOG_WRITE_LOCK_NAME);
const docker=process.env.LIFEOS_DOCKER_BIN??'/usr/bin/docker',store=new RunReceipts(home);
const call=(...args:string[])=>execFileSync(docker,args,{encoding:'utf8',timeout:10000}).trim();
for(const scenario of ['stop','crash','managed-crash']){
 const crash=scenario!=='stop',managed=scenario==='managed-crash';
 const pluginId=managed?'managed.ci-crash':crash?'ci.active-crash':'ci.active-stop';
 const manifest={apiVersion:1,id:pluginId,name:'Active OCI fixture',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker'},capabilities:[],resources:[]};
 const approval={pluginId,version:manifest.version,image,profile:'offline-tool-v1'};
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
  if(crash){
   // Kill the actual experiment process group, including the attached Docker CLI.
   assert.ok(child.pid);process.kill(-child.pid,'SIGKILL');assert.equal((await ended).signal,'SIGKILL');
   assert.equal((await store.readCurrent(runId)).state,'pending');
   assert.equal(call('inspect','--format','{{.State.Running}}',container),'true');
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
  if(registered)registered=await tools.setEnabled(pluginId,false,registered.stateVersion);
  await localApprovals().revoke(pluginId);
  if(registered){assert.equal((await tools.uninstall(pluginId,registered.stateVersion)).removed,true);assert.deepEqual(await tools.list(),[]);console.log('OCI managed crash recovery and uninstall passed');}
  console.log(crash?'OCI actual execution interruption and running orphan recovery passed':'OCI active stop and writer cleanup passed');
 }finally{
  if(child.exitCode===null&&child.signalCode===null&&child.pid){process.kill(-child.pid,'SIGKILL');await ended;}
  if(runId&&container&&call('ps','-aq','--no-trunc','--filter','label=lifeos.run='+runId)===container)call('rm','-f',container);
 }
}
