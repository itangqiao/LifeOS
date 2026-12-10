// CI-only transport/handler seam. No production worker or connection configuration.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {planIntelligenceTask,runIntelligenceTask,listKernelTasks} from '../src/supervisor/kernel-intelligence-task.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import {fixtureWithChatGPT} from '../tests/fixtures/ai-release-fixture.ts';

if(process.env.GITHUB_ACTIONS!=='true'||process.argv.length!==3||process.argv[2]!=='--ci-isolated-fixture'||!process.env.RUNNER_TEMP)
 throw Error('isolated GitHub Actions fixture only');
const prefix=join(process.env.RUNNER_TEMP,'lifeos-pgboss');
const metadata=JSON.parse(await readFile(join(prefix,'node_modules/pg-boss/package.json'),'utf8'));
assert.equal(metadata.version,'12.41.0');
assert.equal(metadata.license,'MIT');
const {PgBoss}=createRequire(join(prefix,'package.json'))('pg-boss');
// Fixed ephemeral service from the dedicated workflow. Never read production DB URLs.
const connection='postgres://lifeos_fixture:fixture_only@127.0.0.1:54329/lifeos_queue_fixture';
const queue='lifeos-fixture-intelligence',ticks='lifeos-fixture-cron';
const clients=new Set(),errors=[];
async function connect(){
 const client=new PgBoss(connection);
 client.on('error',err=>errors.push(String(err?.message??err)));
 clients.add(client);
 await client.start();
 return client;
}
async function close(client){await client.stop();clients.delete(client);}
async function until(fn,ms=10000){
 const end=Date.now()+ms;
 do{const value=await fn();if(value)return value;await sleep(250);}while(Date.now()<end);
 throw Error('fixture observation timeout');
}
const root=await mkdtemp(join(tmpdir(),'lifeos-pgboss-fixture-'));
try{
 for(const [key,name] of Object.entries({LIFEOS_PLUGIN_HOME:'plugins',LIFEOS_MANAGED_HOME:'managed',LIFEOS_RUNTIME_HOME:'runtime',LIFEOS_APPROVAL_HOME:'approvals'}))
  process.env[key]=join(root,name);
 const store=process.env.LIFEOS_PLUGIN_HOME;
 const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
 const supervisor=new FilesystemSupervisor(store);
 await supervisor.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));
 await supervisor.setEnabled(manifest.id,true,(await supervisor.status()).token);
 const plan=await planIntelligenceTask(store);

 let boss=await connect();
 await boss.createQueue(queue,{retryLimit:0,expireInSeconds:60});
 await boss.createQueue(ticks,{retryLimit:0,expireInSeconds:60});
 const jobId=await boss.send(queue,{kind:'fixture-refresh'});
 assert.ok(jobId);
 await close(boss);
 boss=await connect();
 const peer=await connect();
 const [a,b]=await Promise.all([boss.fetch(queue),peer.fetch(queue)]);
 const claimed=[...a,...b];assert.equal(claimed.length,1);
 assert.equal(claimed[0].id,jobId);
 assert.deepEqual(claimed[0].data,{kind:'fixture-refresh'});
 const owner=a.length?boss:peer;
 let calls=0;
 const result=await runIntelligenceTask(store,plan,async()=>{
  calls++;
  const report=fixtureWithChatGPT();report.checkedAt='2026-12-10T13:00:00.000Z';return report;
 });
 assert.equal(result.state,'succeeded');assert.equal(result.changed,true);
 assert.equal(result.sha256,(await planIntelligenceTask(store)).sha256);
 assert.deepEqual(await listKernelTasks(store),[result]);
 await owner.complete(queue,jobId,{receiptId:result.id});
 assert.equal((await boss.getJobById(queue,jobId)).state,'completed');
 // Redelivery of the same approved snapshot must not run the collector again.
 const duplicate=await boss.send(queue,{kind:'fixture-refresh'});
 assert.ok(duplicate);
 assert.equal((await boss.fetch(queue))[0].id,duplicate);
 await assert.rejects(runIntelligenceTask(store,plan,async()=>{calls++;throw Error('unexpected collection');}),/stale kernel task plan/);
 await boss.fail(queue,duplicate,{reason:'stale-plan'});
 assert.equal((await boss.getJobById(queue,duplicate)).state,'failed');
 assert.equal(calls,1);assert.equal((await listKernelTasks(store)).length,1);
 // Pending cancellation is a queue operation; running business cancellation stays in Kernel.
 const cancelled=await boss.send(queue,{kind:'fixture-refresh'});
 assert.ok(cancelled);await boss.cancel(queue,cancelled);
 assert.equal((await boss.getJobById(queue,cancelled)).state,'cancelled');
 assert.deepEqual(await boss.fetch(queue),[]);
 assert.equal((await listKernelTasks(store)).length,1);
 console.log('Persisted queue, competing claims, real fixture handler, stale redelivery and queued cancellation passed');

 // Cron is deliberately wired to a harmless marker, never to automatic business authorization.
 await boss.schedule(ticks,'* * * * *',{kind:'fixture-tick'},{tz:'Asia/Shanghai',retryLimit:0});
 await close(peer);await close(boss);
 boss=await connect();
 const definitions=await boss.getSchedules();
 const definition=definitions.find(x=>x.name===ticks);
 assert.ok(definition);assert.equal(definition.cron,'* * * * *');
 assert.equal(definition.timezone,'Asia/Shanghai');
 let tickId;
 await boss.work(ticks,{batchSize:1,pollingIntervalSeconds:1},async ([job])=>{
  assert.deepEqual(job.data,{kind:'fixture-tick'});
  tickId=job.id;return {fixture:true};
 });
 const observed=await until(async()=>{
  if(!tickId)return false;
  const job=await boss.getJobById(ticks,tickId);
  return job?.state==='completed'?job:false;
 },125000);
 assert.equal(observed.output.fixture,true);
 await boss.unschedule(ticks);
 assert.equal((await boss.getSchedules()).some(x=>x.name===ticks),false);
 assert.equal((await listKernelTasks(store)).length,1);
 assert.deepEqual(errors,[]);
 console.log('Persisted Asia/Shanghai cron, actual worker dispatch and schedule removal passed');
}finally{
 for(const client of clients)await client.stop().catch(()=>{});
 await rm(root,{recursive:true,force:true});
}
