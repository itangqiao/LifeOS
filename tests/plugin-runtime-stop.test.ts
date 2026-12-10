import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stopOwned,type DockerCommand } from '../src/supervisor/oci-adapter.ts';
const id='a'.repeat(64),name='lifeos-test',runId='11111111-1111-4111-8111-111111111111';
function fixture(initial:string|null,options:{foreign?:boolean;unchanged?:boolean;removeOnStop?:boolean}={}){
 let state=initial;const calls:string[][]=[];
 const command:DockerCommand=async(args)=>{
  calls.push([...args]);const ok=(stdout='')=>({code:0,stdout,stderr:''});
  if(args[0]==='ps')return ok(state?id+'\n':'');
  if(args[0]==='container'&&args[1]==='inspect')return ok(JSON.stringify([{Id:id,Name:'/'+name,Config:{Labels:{'lifeos.run':options.foreign?'other':runId}},State:{Status:state}}]));
  if(args[0]==='container'&&args[1]==='stop'){
   assert.deepEqual(args,['container','stop','--time','2',id]);
   if(!options.unchanged)state=options.removeOnStop?null:'exited';return ok();
  }
  throw Error('unexpected command '+args.join(' '));
 };
 return {command,calls};
}
test('stop targets only a verified running container and observes exited state',async()=>{
 const f=fixture('running');assert.deepEqual(await stopOwned(f.command,name,runId),{runId,observed:'exited',stopRequested:true});
 assert.equal(f.calls.some(a=>a.includes('rm')),false);
});
test('concurrent writer cleanup after stop is reported as absent',async()=>{
 const f=fixture('running',{removeOnStop:true});assert.deepEqual(await stopOwned(f.command,name,runId),{runId,observed:'absent',stopRequested:true});
});
test('absent, created and exited observations never send a stop command',async()=>{
 for(const [state,observed] of [[null,'absent'],['created','not-started'],['exited','exited']] as const){
  const f=fixture(state);assert.deepEqual(await stopOwned(f.command,name,runId),{runId,observed,stopRequested:false});
  assert.equal(f.calls.some(a=>a.includes('stop')),false);
 }
});
test('foreign, unexpected and unconfirmed container states fail closed',async()=>{
 const foreign=fixture('running',{foreign:true});await assert.rejects(stopOwned(foreign.command,name,runId),/ownership mismatch/);assert.equal(foreign.calls.some(a=>a.includes('stop')),false);
 const paused=fixture('paused');await assert.rejects(stopOwned(paused.command,name,runId),/unexpected container state/);assert.equal(paused.calls.some(a=>a.includes('stop')),false);
 const unchanged=fixture('running',{unchanged:true});await assert.rejects(stopOwned(unchanged.command,name,runId),/stop unconfirmed/);
});
