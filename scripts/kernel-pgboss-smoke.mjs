// Isolated real PostgreSQL + pg-boss candidate acceptance. Not a production worker.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {bindIntelligenceJob,dispatchIntelligenceJob,INTELLIGENCE_QUEUE,INTELLIGENCE_DAILY_CRON,INTELLIGENCE_DAILY_ZONE} from '../src/supervisor/kernel-scheduled-task.ts';
import {approveIntelligenceSchedule,revokeIntelligenceSchedule,startIntelligenceScheduleWorker,reconcileIntelligenceSchedule} from '../src/supervisor/kernel-schedule-authority.ts';
import {listKernelTasks} from '../src/supervisor/kernel-intelligence-task.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import {fixtureWithChatGPT} from '../tests/fixtures/ai-release-fixture.ts';
if(process.env.GITHUB_ACTIONS!=='true'||!process.env.LIFEOS_QUEUE_TEST_TOOLS||!isAbsolute(process.env.LIFEOS_QUEUE_TEST_TOOLS))throw Error('CI queue fixture only');
const port=Number(process.argv[2]);if(!Number.isInteger(port)||port<1024||port>65535||process.argv.length!==3)throw Error('isolated loopback fixture port required');
const tools=process.env.LIFEOS_QUEUE_TEST_TOOLS,require=createRequire(join(tools,'package.json'));
const meta=JSON.parse(await readFile(join(tools,'node_modules/pg-boss/package.json'),'utf8'));
assert.equal(meta.version,'12.41.0');assert.equal(meta.license,'MIT');
const {PgBoss}=await import(pathToFileURL(require.resolve('pg-boss')).href);
const root=await mkdtemp(join(tmpdir(),'lifeos-queue-fixture-')),manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
const config={host:'127.0.0.1',port,database:'lifeos_queue_fixture',user:'lifeos_queue',password:'isolated-queue-fixture',schema:'lifeos_jobs',max:4,cronMonitorIntervalSeconds:1};
const queue=INTELLIGENCE_QUEUE,cronQueue='lifeos-cron-fixture';
let boss;
async function connect(){
 const instance=new PgBoss(config);
 instance.on('error',e=>console.error('queue fixture error:',e.message));
 await instance.start();return instance;
}
async function verifyCompetingClaims(primary){
 const claimQueue='lifeos-dual-claim-fixture';
 await primary.createQueue(claimQueue,{policy:'exclusive',retryLimit:0,expireInSeconds:60});
 const marker={fixture:'dual-client-claim'};
 const claimId=await primary.send(claimQueue,marker);assert.ok(claimId);
 const peer=await connect();
 try{
  const [a,b]=await Promise.all([primary.fetch(claimQueue),peer.fetch(claimQueue)]);
  const claimed=[...a,...b];
  assert.deepEqual(claimed.map(job=>job.id),[claimId],'two clients must not both claim the same queued job');
  assert.deepEqual(claimed[0].data,marker);
  const owner=a.length?primary:peer;
  await owner.complete(claimQueue,claimId,{fixture:true});
  assert.equal((await primary.getJobById(claimQueue,claimId)).state,'completed');
 }finally{await peer.stop()}
}
async function waitJob(id,state){
 const deadline=Date.now()+45000;
 while(Date.now()<deadline){const row=await boss.getJobById(queue,id);if(row?.state===state)return row;if(row&&['failed','cancelled','completed'].includes(row.state))throw Error('unexpected terminal queue state '+row.state);await delay(200);}
 throw Error('queue state timeout '+state);
}
try{
 const s=new FilesystemSupervisor(root);
 await s.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));
 await s.setEnabled(manifest.id,true,(await s.status()).token);
 const data=await bindIntelligenceJob(root);
 boss=await connect();
 await verifyCompetingClaims(boss);
 console.log('One claim from two independent clients passed');
 await boss.createQueue(queue,{policy:'exclusive',retryLimit:0,expireInSeconds:60});
 await boss.createQueue(cronQueue,{policy:'exclusive',retryLimit:0,expireInSeconds:60});
 const next=boss.previewSchedule(INTELLIGENCE_DAILY_CRON,{tz:INTELLIGENCE_DAILY_ZONE,from:new Date('2026-12-10T00:01:00Z'),count:2});
 assert.deepEqual(next.map(x=>x.toISOString()),['2026-12-11T00:00:00.000Z','2026-12-12T00:00:00.000Z']);
 await boss.schedule(queue,INTELLIGENCE_DAILY_CRON,data,{tz:INTELLIGENCE_DAILY_ZONE,missed:'skip',retryLimit:0});
 const schedule=await boss.getSchedule(queue);
 assert.equal(schedule.cron,INTELLIGENCE_DAILY_CRON);assert.equal(schedule.timezone,INTELLIGENCE_DAILY_ZONE);
 // Prove durable schedule and queue survive a stopped/reopened instance.
 await boss.unschedule(queue);
 const id=await boss.send(queue,data);assert.ok(id);
 assert.equal(await boss.send(queue,data),null,'exclusive queue must reject duplicate outstanding delivery');
 await boss.stop();boss=undefined;
 boss=await connect();
 assert.equal((await boss.getJobById(queue,id)).state,'created');
 // Actual recurring cron occurrence goes through pg-boss, not a custom timer.
 let cronResolve;
 const cronSeen=new Promise(resolve=>{cronResolve=resolve;});
 await boss.work(cronQueue,{batchSize:1,pollingIntervalSeconds:0.5},async([job])=>{await boss.unschedule(cronQueue);cronResolve(job.id);return {observed:true};});
 await boss.schedule(cronQueue,'*/5 * * * * *',{fixture:true},{precision:'second',missed:'skip',retryLimit:0});
 const cronId=await Promise.race([cronSeen,delay(20000).then(()=>{throw Error('cron delivery timeout');})]);assert.ok(cronId);
 let deliveries=0;
 await boss.work(queue,{batchSize:1,pollingIntervalSeconds:0.5},async([job])=>{
  deliveries++;
  try{return await dispatchIntelligenceJob(root,job,async()=>{const report=fixtureWithChatGPT();report.checkedAt='2026-12-10T18:00:00.000Z';return report;});}
  catch{throw Error('delivery refused; inspect authoritative task receipt');}
 });
 await waitJob(id,'completed');
 assert.equal((await listKernelTasks(root))[0].id,id);
 assert.equal(deliveries,1);
 await assert.rejects(dispatchIntelligenceJob(root,{id,data},async()=>assert.fail()),/already recorded/);
 await s.setEnabled(manifest.id,false,(await s.status()).token);
 await s.setEnabled(manifest.id,true,(await s.status()).token);
 const stale=await boss.send(queue,data);assert.ok(stale);await waitJob(stale,'failed');
 assert.equal((await listKernelTasks(root)).length,1);
 await boss.offWork(queue);
 const pending=await boss.send(queue,await bindIntelligenceJob(root));assert.ok(pending);
 await boss.cancel(queue,pending);await waitJob(pending,'cancelled');
 assert.equal((await listKernelTasks(root)).length,1);
 // Actual authorized worker startup and fixed daily registration.
 const freshBinding=await bindIntelligenceJob(root),grant=await approveIntelligenceSchedule(root,freshBinding.revision);
 const configured=await startIntelligenceScheduleWorker(root,boss,async()=>{
  const report=fixtureWithChatGPT();report.checkedAt='2026-12-11T00:00:01.000Z';return report;
 },()=>new Date('2026-12-11T00:00:01.000Z'));
 assert.equal(configured.scheduled,true);
 const registered=await boss.getSchedule(queue);
 assert.equal(registered.cron,INTELLIGENCE_DAILY_CRON);assert.equal(registered.timezone,INTELLIGENCE_DAILY_ZONE);
 const authorized={...freshBinding,grantId:grant.id};
 const scheduled=await boss.send(queue,authorized);assert.ok(scheduled);await waitJob(scheduled,'completed');
 assert.equal((await listKernelTasks(root)).find(r=>r.id===scheduled).state,'succeeded');
 const duplicateDay=await boss.send(queue,authorized);assert.ok(duplicateDay);await waitJob(duplicateDay,'failed');
 await revokeIntelligenceSchedule(root,grant.id);
 const afterRevoke=await boss.send(queue,authorized);assert.ok(afterRevoke);await waitJob(afterRevoke,'failed');
 assert.equal((await reconcileIntelligenceSchedule(root,boss)).scheduled,false);
 assert.equal((await listKernelTasks(root)).length,2);
 console.log('Authorized pg-boss worker, daily claim, revocation and schedule removal passed');
 await boss.offWork(queue);
 const fresh=await bindIntelligenceJob(root),dailyGrant=await approveIntelligenceSchedule(root,fresh.revision,'daily-local-inbox');
 const {MEMBERSHIP_SOURCES,parseMembershipArticle}=await import('../plugins/ai-intelligence/src/membership.ts');
 const titles={plus:'ChatGPT Plus',pro:'ChatGPT Pro',go:'ChatGPT Go',usage:'ChatGPT and Codex usage limits'};
 const at='2026-12-12T00:00:01.000Z';
 const dailyMembers=()=>({schema:1,checkedAt:at,sources:MEMBERSHIP_SOURCES.map(s=>parseMembershipArticle('<main><h1>'+titles[s.id]+'</h1><article><p>Price: $20 per month.</p><p>Access to eligible features.</p><p>Usage limits may vary by account.</p></article></main>',s))});
 await startIntelligenceScheduleWorker(root,boss,async()=>{const p=fixtureWithChatGPT();p.checkedAt=at;return p;},()=>new Date(at),{membership:async()=>dailyMembers()},true);
 const dailyId=await boss.send(queue,{...fresh,grantId:dailyGrant.id});assert.ok(dailyId);await waitJob(dailyId,'completed');
 const dailyReceipt=(await listKernelTasks(root)).find(r=>r.id===dailyId);assert.equal(dailyReceipt.mode,'daily');assert.equal(dailyReceipt.state,'succeeded');assert.equal(dailyReceipt.daily.status,'complete');assert.equal(dailyReceipt.daily.day,'2026-12-12');
 assert.match((await s.preview(manifest.id)).html,/历史档案与待确认情报/);
 await revokeIntelligenceSchedule(root,dailyGrant.id);await reconcileIntelligenceSchedule(root,boss,true);await boss.offWork(queue);
 console.log('Authorized full daily report, immutable archives, local inbox and installed-page CAS via pg-boss passed');
 console.log('pg-boss 12.41.0 / PostgreSQL 17: daily timezone preview, real cron delivery, restart persistence, exclusive queue, shared task receipt, replay/stale refusal and queued cancellation passed');
}finally{try{if(boss)await boss.stop();}finally{await rm(root,{recursive:true,force:true});}}
