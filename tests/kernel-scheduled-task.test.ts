import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {bindIntelligenceJob,dispatchIntelligenceJob} from '../src/supervisor/kernel-scheduled-task.ts';
import {listKernelTasks,requestIntelligenceTaskCancellation} from '../src/supervisor/kernel-intelligence-task.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import manifest from '../plugins/ai-intelligence/manifest.json' with {type:'json'};
import {fixtureWithChatGPT} from './fixtures/ai-release-fixture.ts';
async function fixture(root:string){
 const s=new FilesystemSupervisor(root);
 await s.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));
 await s.setEnabled(manifest.id,true,(await s.status()).token);
 return s;
}
test('queue delivery shares existing task receipt ID; replay and stale installation refused',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-scheduled-'));
 try{
  const s=await fixture(root),data=await bindIntelligenceJob(root),id=randomUUID();
  const output=await dispatchIntelligenceJob(root,{id,data},async()=>{const report=fixtureWithChatGPT();report.checkedAt='2026-12-10T17:00:00.000Z';return report;});
  assert.equal(output.taskId,id);assert.equal((await listKernelTasks(root))[0].id,id);
  await assert.rejects(dispatchIntelligenceJob(root,{id,data},async()=>assert.fail()),/already recorded/);
  await assert.rejects(dispatchIntelligenceJob(root,{id:randomUUID(),data:{...data,url:'https://example.com'}},async()=>assert.fail()),/invalid intelligence job binding/);
  await s.setEnabled(manifest.id,false,(await s.status()).token);
  await s.setEnabled(manifest.id,true,(await s.status()).token);
  await assert.rejects(dispatchIntelligenceJob(root,{id:randomUUID(),data},async()=>assert.fail()),/stale scheduled/);
  assert.equal((await listKernelTasks(root)).length,1);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('cancelled delivery is not successful and cannot replay',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-scheduled-'));
 try{
  const s=await fixture(root),data=await bindIntelligenceJob(root),id=randomUUID(),before=await s.staticRefreshPlan(manifest.id);
  await assert.rejects(dispatchIntelligenceJob(root,{id,data},async()=>{
   await requestIntelligenceTaskCancellation(root,id);return fixtureWithChatGPT();
  }),/result not successful/);
  assert.equal((await listKernelTasks(root))[0].state,'cancelled');
  assert.equal((await s.staticRefreshPlan(manifest.id)).sha256,before.sha256);
  await assert.rejects(dispatchIntelligenceJob(root,{id,data},async()=>assert.fail()),/already recorded/);
 }finally{await rm(root,{recursive:true,force:true});}
});
