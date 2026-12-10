import assert from 'node:assert/strict';
import { spawn,execFileSync } from 'node:child_process';
import { rm,lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { RunReceipts } from '../src/supervisor/run-receipts.ts';
import { localApprovals } from '../src/supervisor/runtime-approvals.ts';
import { stopLocalRun,recoverLocalRun } from '../src/supervisor/oci-adapter.ts';
const image=process.argv[2],home=process.env.LIFEOS_RUNTIME_HOME,approvalHome=process.env.LIFEOS_APPROVAL_HOME;
if(process.env.GITHUB_ACTIONS!=='true'||!image||!home||!approvalHome)throw Error('isolated CI fixture only');
const docker=process.env.LIFEOS_DOCKER_BIN??'/usr/bin/docker',store=new RunReceipts(home);
const call=(...args:string[])=>execFileSync(docker,args,{encoding:'utf8',timeout:10000}).trim();
for(const crash of [false,true]){
 const pluginId=crash?'ci.active-crash':'ci.active-stop';
 const manifest={apiVersion:1,id:pluginId,name:'Active OCI fixture',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker'},capabilities:[],resources:[]};
 await localApprovals().approve(manifest,{pluginId,version:manifest.version,image,profile:'offline-tool-v1'});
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
   for(const dir of [home,approvalHome]){
    const lock=join(dir,'.lock');assert.ok((await lstat(lock)).isDirectory());
    // The isolated test knows its only writer has exited.
    await rm(lock,{recursive:true});
   }
   const recovery=await recoverLocalRun(runId);
   assert.equal(recovery.currentlyAbsent,true);assert.equal(recovery.state,'uncertain');
   assert.equal((await store.readCurrent(runId)).state,'uncertain');
  }else{
   const stopped=await stopLocalRun(runId);
   assert.equal(stopped.stopRequested,true);assert.ok(['exited','absent'].includes(stopped.observed));
   assert.equal((await ended).code,0);
   const receipt=await store.readCurrent(runId);
   assert.equal(receipt.state,'cleaned');assert.ok(Number.isInteger(receipt.exitCode));
  }
  assert.equal(call('ps','-aq','--filter','label=lifeos.run='+runId),'');
  await localApprovals().revoke(pluginId);
  console.log(crash?'OCI actual execution interruption and running orphan recovery passed':'OCI active stop and writer cleanup passed');
 }finally{
  if(child.exitCode===null&&child.signalCode===null&&child.pid){process.kill(-child.pid,'SIGKILL');await ended;}
  if(runId&&container&&call('ps','-aq','--no-trunc','--filter','label=lifeos.run='+runId)===container)call('rm','-f',container);
 }
}
