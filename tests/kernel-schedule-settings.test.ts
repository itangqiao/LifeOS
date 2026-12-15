import {setTimeout as delay} from 'node:timers/promises';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {observeScheduleSettings,previewDailySchedule,approveDailySchedule} from '../src/supervisor/kernel-schedule-settings.ts';
import {approveIntelligenceSchedule,revokeIntelligenceSchedule} from '../src/supervisor/kernel-schedule-authority.ts';
import {bindIntelligenceJob} from '../src/supervisor/kernel-scheduled-task.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import manifest from '../plugins/ai-intelligence/manifest.json' with {type:'json'};
import {fixtureWithChatGPT} from './fixtures/ai-release-fixture.ts';
async function setup(root:string){
 const s=new FilesystemSupervisor(root);
 await s.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));
 await s.setEnabled(manifest.id,true,(await s.status()).token);return s;
}
test('schedule settings distinguish approval, current installation and advisory worker lock',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-schedule-settings-'));
 try{
  const s=await setup(root);
  const before=await observeScheduleSettings(root);assert.equal(before.grant,null);assert.equal(before.workerLock,false);
  const p=await previewDailySchedule(root),g=await approveDailySchedule(root,p.revision,p.priorGrantId);
  await mkdir(join(root,'.kernel-scheduler','.worker-lock'),{mode:0o700});
  const next=await observeScheduleSettings(root);
  assert.equal(next.advisory,true);assert.equal(next.workerLock,true);assert.equal(next.grant?.scope,'daily-local-inbox');assert.equal(next.grant?.current,true);
  assert.equal(next.grant?.lastOutcome,null);assert.equal(Object.hasOwn(next.grant!,'revision'),false);
  await s.setEnabled(manifest.id,false,(await s.status()).token);
  assert.equal((await observeScheduleSettings(root)).grant?.current,false);
  await revokeIntelligenceSchedule(root,g.id);assert.equal((await observeScheduleSettings(root)).grant?.state,'revoked');
 }finally{await rm(root,{recursive:true,force:true});}
});
test('stale preview cannot approve after intervening grant; legacy grant never silently expands',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-schedule-settings-stale-'));
 try{
  await setup(root);const p=await previewDailySchedule(root),binding=await bindIntelligenceJob(root);
  const legacy=await approveIntelligenceSchedule(root,binding.revision);
  await assert.rejects(previewDailySchedule(root),/revoke existing/);
  assert.equal((await observeScheduleSettings(root)).grant?.scope,'refresh');
  await revokeIntelligenceSchedule(root,legacy.id);
  await assert.rejects(approveDailySchedule(root,p.revision,p.priorGrantId),/stale schedule approval preview/);
  const next=await previewDailySchedule(root);assert.equal(next.priorGrantId,legacy.id);
  const g=await approveDailySchedule(root,next.revision,next.priorGrantId);assert.equal(g.scope,'daily-local-inbox');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('one schedule read tolerates a short static reader but never steals a persistent lock',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-schedule-reader-'));
 try{
  await setup(root);
  const lock=join(root,'.lock');
  await mkdir(lock,{mode:0o700});
  const [observed]=await Promise.all([observeScheduleSettings(root),delay(50).then(()=>rmdir(lock))]);
  assert.equal(observed.installation,'enabled');
  await mkdir(lock,{mode:0o700});
  assert.equal((await observeScheduleSettings(root)).installation,'unconfirmed');
  await rmdir(lock); // Only the simulated owner may release this lock.
 }finally{await rm(root,{recursive:true,force:true});}
});
