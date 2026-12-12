import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {bindIntelligenceJob} from '../src/supervisor/kernel-scheduled-task.ts';
import {approveIntelligenceSchedule,revokeIntelligenceSchedule,inspectIntelligenceSchedule,dispatchAuthorizedIntelligenceJob} from '../src/supervisor/kernel-schedule-authority.ts';
import {listKernelTasks} from '../src/supervisor/kernel-intelligence-task.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import manifest from '../plugins/ai-intelligence/manifest.json' with {type:'json'};
import {fixtureWithChatGPT} from './fixtures/ai-release-fixture.ts';
const at=(day:string)=>()=>new Date(day+'T00:00:01.000Z');
async function setup(root:string){
 const s=new FilesystemSupervisor(root);
 await s.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));
 await s.setEnabled(manifest.id,true,(await s.status()).token);
 return s;
}
test('schedule requires explicit persistent approval, exact revision and one claim per day',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-schedule-authority-'));
 try{
  await setup(root);const binding=await bindIntelligenceJob(root);
  assert.equal((await inspectIntelligenceSchedule(root)).grant,null);
  await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id:randomUUID(),data:{...binding,grantId:randomUUID()}},async()=>assert.fail(),at('2026-12-11')),/approval required/);
  const g=await approveIntelligenceSchedule(root,binding.revision),data={...binding,grantId:g.id},id=randomUUID();
  await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id,data},async()=>assert.fail(),()=>new Date('2026-12-11T01:00:00Z')),/outside scheduled/);
  assert.equal((await dispatchAuthorizedIntelligenceJob(root,{id,data},async()=>fixtureWithChatGPT(),at('2026-12-11'))).state,'succeeded');
  await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id:randomUUID(),data},async()=>assert.fail(),at('2026-12-11')),/already claimed/);
  await revokeIntelligenceSchedule(root,g.id);
  const g2=await approveIntelligenceSchedule(root,binding.revision);
  await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id:randomUUID(),data},async()=>assert.fail(),at('2026-12-12')),/authorization revoked or changed/);
  await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id:randomUUID(),data:{...binding,grantId:g2.id}},async()=>assert.fail(),at('2026-12-11')),/already claimed/);
  assert.equal((await inspectIntelligenceSchedule(root)).grant?.lastDelivery,id);
  assert.equal((await listKernelTasks(root)).length,1);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('revocation during collection prevents page publication and consumes daily claim',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-schedule-revoke-'));
 try{
  const s=await setup(root),binding=await bindIntelligenceJob(root),g=await approveIntelligenceSchedule(root,binding.revision),before=await s.staticRefreshPlan(manifest.id),id=randomUUID();
  await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id,data:{...binding,grantId:g.id}},async()=>{
   await revokeIntelligenceSchedule(root,g.id);
   const report=fixtureWithChatGPT();report.checkedAt='2026-12-11T00:00:01.000Z';return report;
  },at('2026-12-11')),/result not successful/);
  assert.equal((await s.staticRefreshPlan(manifest.id)).sha256,before.sha256);
  assert.equal((await listKernelTasks(root))[0].state,'unconfirmed');
  assert.equal((await inspectIntelligenceSchedule(root)).grant?.state,'revoked');
 }finally{await rm(root,{recursive:true,force:true});}
});
test('disable and re-enable invalidates durable schedule grant',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-schedule-revision-'));
 try{
  const s=await setup(root),binding=await bindIntelligenceJob(root),g=await approveIntelligenceSchedule(root,binding.revision);
  await s.setEnabled(manifest.id,false,(await s.status()).token);await s.setEnabled(manifest.id,true,(await s.status()).token);
  await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id:randomUUID(),data:{...binding,grantId:g.id}},async()=>assert.fail(),at('2026-12-11')),/scheduled installation changed/);
  assert.equal((await listKernelTasks(root)).length,0);
 }finally{await rm(root,{recursive:true,force:true});}
});
