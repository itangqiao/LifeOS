import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,readdir,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {listKernelTasks,planIntelligenceTask,runIntelligenceTask} from '../src/supervisor/kernel-intelligence-task.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import {fixtureWithChatGPT} from './fixtures/ai-release-fixture.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
async function fixture(root:string){
 const s=new FilesystemSupervisor(root);
 await s.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));
 await s.setEnabled(manifest.id,true,(await s.status()).token);
 return s;
}
test('real intelligence refresh records task, publishes changed report and persists receipt',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-task-'));
 try{
  const s=await fixture(root),plan=await planIntelligenceTask(root);
  const report=fixtureWithChatGPT();report.checkedAt='2026-12-10T13:00:00.000Z';
  const done=await runIntelligenceTask(root,plan,async()=>report);
  assert.equal(done.state,'succeeded');
  if(done.state!=='succeeded')assert.fail('task not completed');
  assert.equal(done.changed,true);assert.equal(done.sha256,(await s.staticRefreshPlan(manifest.id)).sha256);
  assert.equal(done.historicalSources,0);
  assert.deepEqual(await listKernelTasks(root),[done]);
  const files=await readdir(join(root,'.kernel-tasks'));assert.deepEqual(files,[done.id+'.json']);
  const disk=await readFile(join(root,'.kernel-tasks',files[0]),'utf8');
  assert.doesNotMatch(disk,/Fixture ChatGPT update|Fixture stable notes|<script>/);
  await assert.rejects(runIntelligenceTask(root,plan,async()=>assert.fail('stale plan collected')),/stale kernel task plan/);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('task is visible while running, duplicate is blocked and disabled plugin cannot publish',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-task-'));
 try{
  const s=await fixture(root),plan=await planIntelligenceTask(root);
  const done=await runIntelligenceTask(root,plan,async()=>{
   assert.equal((await listKernelTasks(root))[0].state,'running');
   await assert.rejects(runIntelligenceTask(root,plan,async()=>assert.fail()),/kernel task busy/);
   await s.setEnabled(manifest.id,false,(await s.status()).token);
   return fixtureWithChatGPT();
  });
  assert.equal(done.state,'unconfirmed');
  await assert.rejects(planIntelligenceTask(root),/plugin inactive/);
  await s.setEnabled(manifest.id,true,(await s.status()).token);
  assert.equal((await s.staticRefreshPlan(manifest.id)).sha256,plan.sha256);
  assert.deepEqual(await listKernelTasks(root),[done]);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('no task execution for missing plugin or stale task lock',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-task-'));
 try{
  assert.deepEqual(await listKernelTasks(root),[]);
  await assert.rejects(planIntelligenceTask(root),/plugin not installed/);
  await fixture(root);const plan=await planIntelligenceTask(root);
  await mkdir(join(root,'.kernel-tasks'),{mode:0o700});await mkdir(join(root,'.kernel-tasks','.lock'),{mode:0o700});
  await assert.rejects(runIntelligenceTask(root,plan,async()=>assert.fail()),/busy or stale/);
 }finally{await rm(root,{recursive:true,force:true});}
});
