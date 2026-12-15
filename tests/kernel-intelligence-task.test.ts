import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,readdir,mkdir,rmdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {listKernelTasks,planIntelligenceTask,runIntelligenceTask,observeKernelTasks,recoverIntelligenceTask,requestIntelligenceTaskCancellation} from '../src/supervisor/kernel-intelligence-task.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import {fixtureWithChatGPT} from './fixtures/ai-release-fixture.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
async function fixture(root:string){
 const s=new FilesystemSupervisor(root);
 await s.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));
 await s.setEnabled(manifest.id,true,(await s.status()).token);
 return s;
}
test('preview shares bounded static reads but never removes a persistent owner',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-preview-'));
 try{
  const store=await fixture(root),expected=await store.staticRefreshPlan(manifest.id);
  const lock=join(root,'.lock');
  await mkdir(lock,{mode:0o700});
  const [plan]=await Promise.all([planIntelligenceTask(root),delay(60).then(()=>rmdir(lock))]);
  assert.equal(plan.token,expected.token);assert.equal(plan.sha256,expected.sha256);
  await mkdir(lock,{mode:0o700});
  await assert.rejects(planIntelligenceTask(root),/store locked/);
  await rmdir(lock);
 }finally{await rm(root,{recursive:true,force:true});}
});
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

test('actual interrupted process remains blocked; explicit recovery preserves report and permits fresh task',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-task-crash-'));
 let child:ReturnType<typeof spawn>|undefined;
 try{
  const s=await fixture(root),plan=await planIntelligenceTask(root);
  const moduleUrl=new URL('../src/supervisor/kernel-intelligence-task.ts',import.meta.url).href;
  const worker=`import {runIntelligenceTask} from ${JSON.stringify(moduleUrl)};
  await runIntelligenceTask(${JSON.stringify(root)},${JSON.stringify(plan)},async()=>{console.log('ready');await new Promise(()=>setInterval(()=>{},1000));});`;
  child=spawn(process.execPath,['--experimental-strip-types','--input-type=module','-e',worker],{stdio:['ignore','pipe','pipe']});
  const ended=once(child,'exit');
  await new Promise<void>((resolve,reject)=>{
   let out='',err='';const timer=setTimeout(()=>reject(Error('child fixture timeout '+err)),10000);
   child!.stderr!.on('data',b=>{err+=String(b);});
   child!.stdout!.on('data',b=>{out+=String(b);if(out.includes('ready')){clearTimeout(timer);resolve();}});
   child!.once('exit',()=>{clearTimeout(timer);reject(Error('child exited early '+err));});
  });
  const snapshot=await observeKernelTasks(root);
  assert.equal(snapshot.locked,true);assert.equal(snapshot.running,1);
  assert.equal(Object.hasOwn(snapshot.records[0],'expectedSha256'),false);
  const id=snapshot.records[0].id;
  await assert.rejects(recoverIntelligenceTask(root,id),/busy or stale lock/);
  child.kill('SIGKILL');await ended;
  await assert.rejects(recoverIntelligenceTask(root,id),/busy or stale lock/);
  // Only this fixture knows the old process was reaped. Production operator
  // must verify the old process and all writers before manual stale removal.
  await rmdir(join(root,'.kernel-tasks','.lock'));
  await assert.rejects(runIntelligenceTask(root,plan,async()=>assert.fail()),/unresolved kernel task/);
  assert.equal((await recoverIntelligenceTask(root,id)).state,'unconfirmed');
  assert.equal((await s.staticRefreshPlan(manifest.id)).sha256,plan.sha256);
  await assert.rejects(recoverIntelligenceTask(root,id),/only an interrupted/);
  const done=await runIntelligenceTask(root,await planIntelligenceTask(root),async()=>fixtureWithChatGPT());
  assert.equal(done.state,'succeeded');
  const after=await observeKernelTasks(root);
  assert.equal(after.running,0);assert.equal(after.locked,false);assert.equal(after.unconfirmed,1);
 }finally{
  if(child&&child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill('SIGKILL');await exited;}
  await rm(root,{recursive:true,force:true});
 }
});

test('accepted cancellation is durable and prevents any page publication',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-task-cancel-'));
 try{
  const s=await fixture(root),plan=await planIntelligenceTask(root);
  const done=await runIntelligenceTask(root,plan,async()=>{
   const row=(await listKernelTasks(root))[0];
   assert.equal(row.state,'running');if(row.state!=='running')assert.fail();
   assert.equal(row.phase,'collecting');
   const accepted=await requestIntelligenceTaskCancellation(root,row.id);
   assert.equal(accepted.state,'cancel-requested');
   assert.deepEqual(await requestIntelligenceTaskCancellation(root,row.id),accepted);
   const next=fixtureWithChatGPT();next.checkedAt='2026-12-10T15:00:00.000Z';return next;
  });
  assert.equal(done.state,'cancelled');assert.equal((await s.staticRefreshPlan(manifest.id)).sha256,plan.sha256);
  await assert.rejects(requestIntelligenceTaskCancellation(root,done.id),/active task lock/);
  const next=await runIntelligenceTask(root,await planIntelligenceTask(root),async()=>fixtureWithChatGPT());
  assert.equal(next.state,'succeeded');
 }finally{await rm(root,{recursive:true,force:true});}
});
test('publication phase refuses cancellation and retains acknowledged result',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-task-publish-'));
 const original=FilesystemSupervisor.prototype.refreshStaticPage;
 try{
  await fixture(root);const plan=await planIntelligenceTask(root);
  let checked=false;
  // Narrow host fixture intercepts actual CAS only after task has durably
  // entered publishing. No production option exposes this seam.
  FilesystemSupervisor.prototype.refreshStaticPage=async function(bytes,expected){
   const row=(await listKernelTasks(root))[0];
   assert.equal(row.state,'running');if(row.state!=='running')assert.fail();
   assert.equal(row.phase,'publishing');
   await assert.rejects(requestIntelligenceTaskCancellation(root,row.id),/publication started/);
   checked=true;return original.call(this,bytes,expected);
  };
  const done=await runIntelligenceTask(root,plan,async()=>fixtureWithChatGPT());
  assert.equal(checked,true);assert.equal(done.state,'succeeded');
 }finally{FilesystemSupervisor.prototype.refreshStaticPage=original;await rm(root,{recursive:true,force:true});}
});
