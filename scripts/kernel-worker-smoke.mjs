// CI-only actual foreground worker process, with isolated local PostgreSQL.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {readFile,writeFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import {fixtureWithChatGPT} from '../tests/fixtures/ai-release-fixture.ts';
import {bindIntelligenceJob,INTELLIGENCE_QUEUE} from '../src/supervisor/kernel-scheduled-task.ts';
import {approveIntelligenceSchedule,revokeIntelligenceSchedule} from '../src/supervisor/kernel-schedule-authority.ts';
import {readWorkerConfiguration,workerConnectionOptions,QUEUE_SCHEMA} from '../src/supervisor/kernel-worker-config.ts';
if(process.env.GITHUB_ACTIONS!=='true'||process.argv.length!==3)throw Error('CI worker fixture only');
const path=process.argv[2],c=await readWorkerConfiguration(path),root=c.pluginRoot;
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
const supervisor=new FilesystemSupervisor(root);
await supervisor.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));
await supervisor.setEnabled(manifest.id,true,(await supervisor.status()).token);
const cli='scripts/kernel-intelligence-worker.mjs',args=['--experimental-strip-types',cli];
const check=JSON.parse(execFileSync(process.execPath,[...args,'check',path],{encoding:'utf8',timeout:20000}));assert.equal(check.state,'checked');
const wrong=join(root,'wrong-worker-config.json');
await writeFile(wrong,JSON.stringify({...c,databaseOid:c.databaseOid==='1'?'2':'1'}),{mode:0o600,flag:'wx'});
assert.throws(()=>execFileSync(process.execPath,[...args,'check',wrong],{encoding:'utf8',timeout:20000}),e=>e.status===1);
const grant=await approveIntelligenceSchedule(root,(await bindIntelligenceJob(root)).revision,'daily-local-inbox');
const require=createRequire(join(c.dependencyDirectory,'package.json'));
const {PgBoss}=await import(pathToFileURL(require.resolve('pg-boss')).href);
let inspector,child;
async function launch(){
 const p=spawn(process.execPath,[...args,'run',path,'--confirm-local-worker'],{stdio:['ignore','pipe','pipe']});
 child=p;
 let output='',err='';
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('worker startup timeout')),25000);
  p.stderr.on('data',b=>{err+=String(b);});
  p.stdout.on('data',b=>{output+=String(b);if(output.includes('"state":"running"')){clearTimeout(timer);try{const row=output.split('\n').filter(Boolean).map(x=>JSON.parse(x)).find(x=>x.state==='running');assert.equal(row.scope,'daily-local-inbox');resolve();}catch(e){reject(e);}}});
  p.once('exit',()=>{clearTimeout(timer);reject(Error('worker exited early: '+output+' '+err));});
 });
 return p;
}
async function exited(p,signal){
 const result=once(p,'exit');if(signal)p.kill(signal);
 const timeout=AbortSignal.timeout(35000);
 const values=await Promise.race([result,new Promise((_,reject)=>timeout.addEventListener('abort',()=>reject(Error('worker exit timeout')),{once:true}))]);
 assert.equal(values[0],0);assert.equal(values[1],null);child=undefined;
 await assert.rejects(lstat(join(root,'.kernel-scheduler','.worker-lock')),{code:'ENOENT'});
}
try{
 await launch();
 inspector=new PgBoss({...workerConnectionOptions(c),schema:QUEUE_SCHEMA,max:2});
 inspector.on('error',()=>{});await inspector.start();
 const schedule=await inspector.getSchedule(INTELLIGENCE_QUEUE);
 assert.equal(schedule.cron,'0 8 * * *');assert.equal(schedule.timezone,'Asia/Shanghai');
 assert.throws(()=>execFileSync(process.execPath,[...args,'run',path,'--confirm-local-worker'],{encoding:'utf8',timeout:20000}),e=>e.status===1);
 await exited(child,'SIGTERM');
 assert.equal((await inspector.getSchedule(INTELLIGENCE_QUEUE)).cron,'0 8 * * *');
 await launch();
 await revokeIntelligenceSchedule(root,grant.id);
 await exited(child);
 // The exact pg-boss version may represent an absent schedule as null or undefined.
 assert.ok(!(await inspector.getSchedule(INTELLIGENCE_QUEUE)));
 console.log('Actual local daily worker check, identity refusal, exclusive process, graceful SIGTERM, restart, revoke and schedule removal passed');
}finally{
 if(child&&child.exitCode===null&&child.signalCode===null){const done=once(child,'exit');child.kill('SIGKILL');await done;}
 if(inspector)await inspector.stop();
}
