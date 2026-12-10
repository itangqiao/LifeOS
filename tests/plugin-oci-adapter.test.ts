import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectApprovedImage,executeOffline,boundedDockerCommand,type DockerCommand } from '../src/supervisor/oci-adapter.ts';
import type { PluginManifest } from '../packages/plugin-sdk/src/index.ts';
const manifest:PluginManifest={apiVersion:1,id:'demo.worker',name:'Worker',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker.js'},capabilities:[],resources:[{kind:'process',key:'worker',retention:'runtime'}]};
const image='ghcr.io/example/worker@sha256:'+'a'.repeat(64);
const approval={pluginId:manifest.id,version:manifest.version,profile:'offline-tool-v1',image};
const imageId='sha256:'+'b'.repeat(64),id='c'.repeat(64);
const imageInfo={Id:imageId,Os:'linux',Architecture:'amd64',RepoDigests:[image],Config:{Volumes:null,Cmd:['/worker']}};
const json=(v:unknown)=>JSON.stringify([v]);
test('image preflight requires exact repository digest, Linux platform and no declared volume',()=>{
 assert.equal(inspectApprovedImage(json(imageInfo),image),imageId);
 for(const bad of [{...imageInfo,RepoDigests:['different']},{...imageInfo,Os:'windows'},{...imageInfo,Architecture:'386'},{...imageInfo,Config:{Volumes:{'/data':{}},Cmd:['/worker']}},{...imageInfo,Config:{}}])assert.throws(()=>inspectApprovedImage(json(bad),image));
});
test('Docker Hub official image shorthand normalizes only the exact approved reference',()=>{
 const digest='sha256:'+'a'.repeat(64),i={...imageInfo,RepoDigests:['hello-world@'+digest]};
 assert.equal(inspectApprovedImage(json(i),'docker.io/library/hello-world@'+digest),imageId);
 assert.throws(()=>inspectApprovedImage(json(i),'other.example/library/hello-world@'+digest));
});
type Options={unsafe?:boolean;timeout?:boolean;cleanupFail?:boolean;foreign?:boolean;exitCode?:number;unknownExit?:boolean;lostCreate?:boolean;lostCreateAbsent?:boolean};
function fake(o:Options={}){
 const calls:string[][]=[];let name='',run='',exists=false,exited=false;
 const command:DockerCommand=async(args,timeout,limit)=>{
  calls.push([...args]);assert.ok(timeout<=60000);assert.ok(limit<=256*1024);
  const ok=(stdout='')=>({code:0,stdout,stderr:''});
  if(args[0]==='image')return ok(json(imageInfo));
  if(args[0]==='create'){
   name=args.find(x=>x.startsWith('--name='))!.slice(7);run=args.find(x=>x.startsWith('--label=lifeos.run='))!.slice('--label=lifeos.run='.length);
   assert.equal(args.at(-1),imageId);assert.ok(args.includes('--no-healthcheck'));assert.ok(args.includes('--log-driver=none'));
   exists=!o.lostCreateAbsent;if(o.lostCreate||o.lostCreateAbsent)throw Error('lost create response');return ok(id+'\n');
  }
  if(args[0]==='container'&&args[1]==='inspect')return ok(json({
   Id:id,Name:'/'+name,Image:imageId,Config:{User:'65532:65532',Healthcheck:{Test:['NONE']},Labels:{'lifeos.run':o.foreign?'foreign':run}},
   HostConfig:{NetworkMode:o.unsafe?'bridge':'none',IpcMode:'none',ReadonlyRootfs:true,Privileged:false,Memory:134217728,MemorySwap:134217728,NanoCpus:500000000,PidsLimit:64,CapDrop:['ALL'],SecurityOpt:['no-new-privileges'],LogConfig:{Type:'none'},Tmpfs:{'/tmp':'rw,noexec,nosuid,nodev,size=16m'}},
   Mounts:[],State:{Status:exited&&!o.unknownExit?'exited':'created',ExitCode:o.exitCode??0}
  }));
  if(args[0]==='start'){if(o.timeout)throw Error('Docker command timed out');exited=true;return {code:o.exitCode??0,stdout:'hello',stderr:''};}
  if(args[0]==='ps')return ok(exists?id+'\n':'');
  if(args[0]==='container'&&args[1]==='rm'){if(o.cleanupFail)return {code:1,stdout:'',stderr:'failed'};exists=false;return ok(id);}
  throw Error('unexpected command '+args.join(' '));
 };
 return {command,calls,exists:()=>exists};
}
test('controlled create/inspect/start/exit inspection and cleanup returns actual exit status',async()=>{
 const f=fake({exitCode:7});const r=await executeOffline(manifest,approval,f.command);
 assert.equal(r.exitCode,7);assert.equal(r.stdout,'hello');assert.equal(r.cleaned,true);assert.equal(f.exists(),false);
 assert.ok(f.calls.findIndex(x=>x[0]==='start')>f.calls.findIndex(x=>x[0]==='container'&&x[1]==='inspect'));
});
test('unsafe actual configuration never starts and owned container is removed',async()=>{
 const f=fake({unsafe:true});await assert.rejects(executeOffline(manifest,approval,f.command),/isolation policy/);
 assert.equal(f.calls.some(x=>x[0]==='start'),false);assert.equal(f.exists(),false);
});
test('timeout and lost create reply trigger ownership-checked cleanup',async()=>{
 for(const options of [{timeout:true},{lostCreate:true},{unknownExit:true}]){
  const f=fake(options);await assert.rejects(executeOffline(manifest,approval,f.command));assert.equal(f.exists(),false);
 }
});
test('cleanup failure or ownership mismatch never reports successful execution',async()=>{
 for(const options of [{cleanupFail:true},{foreign:true}]){
  const f=fake(options);await assert.rejects(executeOffline(manifest,approval,f.command),/cleanup unconfirmed for run/);assert.equal(f.exists(),true);
  if(options.foreign)assert.equal(f.calls.some(x=>x[0]==='container'&&x[1]==='rm'),false);
 }
});
test('invalid approval or timeout never sends Docker commands',async()=>{
 const f=fake();await assert.rejects(executeOffline(manifest,{...approval,image:'latest'},f.command));await assert.rejects(executeOffline(manifest,approval,f.command,0));assert.deepEqual(f.calls,[]);
});
test('bounded command rejects excess output and timeout without invoking a shell',async()=>{
 const cmd=boundedDockerCommand(process.execPath,'/tmp/test.sock','/tmp');
 // The fixed Docker flags are invalid for Node and yield a bounded failure, not shell execution.
 const result=await cmd(['anything'],2000,4096);assert.notEqual(result.code,0);
 await assert.rejects(cmd(['anything'],2000,1),/output limit/);
});

test('journal persists before create and distinguishes removed from absent after lost reply',async()=>{
 for(const options of [{},{lostCreate:true},{lostCreateAbsent:true}]){
  const f=fake(options),states:string[]=[];
  const journal={begin:async()=>{assert.equal(f.calls.some(x=>x[0]==='create'),false);states.push('pending');},finish:async(_id:string,state:string)=>{states.push(state);}};
  const run=executeOffline(manifest,approval,f.command,15000,journal);
  if(options.lostCreate||options.lostCreateAbsent)await assert.rejects(run,/lost create/);else await run;
  assert.deepEqual(states,['pending',options.lostCreateAbsent?'uncertain':'cleaned']);
 }
 const f=fake();await assert.rejects(executeOffline(manifest,approval,f.command,15000,{begin:async()=>{throw Error('receipt write failed');},finish:async()=>{}}),/receipt write failed/);
 assert.equal(f.calls.some(x=>x[0]==='create'),false);
});

test('journal records execution approval and only verified exit status',async()=>{
 const approvalId='12345678-1234-4234-8234-123456789abc';
 for(const unknownExit of [false,true]){
  const f=fake({unknownExit});let recordedId:string|undefined,recordedExit:number|undefined;
  const journal={begin:async(r:Parameters<NonNullable<Parameters<typeof executeOffline>[4]>['begin']>[0])=>{recordedId=r.approvalId;},finish:async(_id:string,_state:string,exitCode?:number)=>{recordedExit=exitCode;}};
  const run=executeOffline(manifest,approval,f.command,15000,journal,approvalId);
  if(unknownExit)await assert.rejects(run,/exit status unconfirmed/);else await run;
  assert.equal(recordedId,approvalId);assert.equal(recordedExit,unknownExit?undefined:0);
 }
});

test('lost create reply with actual removal records affirmative cleanup evidence without an exit code',async()=>{
 const f=fake({lostCreate:true});let state='',evidence:unknown,exit:number|undefined;
 const journal={begin:async()=>{},finish:async(_id:string,s:string,code?:number,e?:unknown)=>{state=s;evidence=e;exit=code;}};
 await assert.rejects(executeOffline(manifest,approval,f.command,15000,journal),/lost create/);
 assert.equal(state,'cleaned');assert.deepEqual(evidence,{source:'execution',containerId:id});assert.equal(exit,undefined);
});
