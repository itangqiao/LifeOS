// Explicit foreground worker. The operator owns the local DB and store.
import {isAbsolute} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import pg from 'pg';
import {PgBoss} from 'pg-boss';
import {bindIntelligenceJob,INTELLIGENCE_QUEUE} from '../../src/supervisor/kernel-scheduled-task.ts';
import {inspectIntelligenceSchedule,startIntelligenceScheduleWorker} from '../../src/supervisor/kernel-schedule-authority.ts';

const DB='lifeos_scheduler',ROLE='lifeos_scheduler';
async function run(){
 if(process.argv.length!==3||process.argv[2]!=='--confirm-local-refresh-worker')
  throw Error('explicit local worker confirmation required');
 const root=process.env.LIFEOS_PLUGIN_HOME;
 if(!root||!isAbsolute(root))throw Error('absolute LIFEOS_PLUGIN_HOME required');
 for(const key of ['LIFEOS_MANAGED_HOME','LIFEOS_RUNTIME_HOME','LIFEOS_APPROVAL_HOME'])
  if(!process.env[key]||!isAbsolute(process.env[key]))throw Error('absolute shared store roots required');
 const portText=process.env.LIFEOS_SCHEDULER_PORT??'5432';
 if(!/^\d{1,5}$/.test(portText)||Number(portText)<1024||Number(portText)>65535)throw Error('invalid loopback database port');
 const password=process.env.LIFEOS_SCHEDULER_PASSWORD;
 if(!password)throw Error('dedicated database password required');
 const config={host:'127.0.0.1',port:Number(portText),database:DB,user:ROLE,password,ssl:false,connectionTimeoutMillis:5000,application_name:'lifeos-intelligence-scheduler'};
 const client=new pg.Client(config);
 try{
  await client.connect();
  const result=await client.query(`SELECT current_database() AS db, current_user AS usr, session_user AS ses, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, EXISTS(SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid) AS memberships FROM pg_roles r WHERE rolname=current_user`);
  const r=result.rows[0];
  if(result.rowCount!==1||r.db!==DB||r.usr!==ROLE||r.ses!==ROLE||r.rolsuper||r.rolcreatedb||r.rolcreaterole||r.rolreplication||r.rolbypassrls||r.memberships)throw Error('unsafe dedicated database role');
 }finally{await client.end();}
 const boss=new PgBoss({...config,schema:'lifeos_jobs',max:4});
 let stopping=false,started=false,workerStarted=false,failed=false;
 let signal='operator stop';
 const stop=(why)=>{stopping=true;signal=why;};
 const interrupt=()=>stop('signal');
 const error=()=>{failed=true;stop('queue error');};
 process.on('SIGINT',interrupt);process.on('SIGTERM',interrupt);boss.on('error',error);
 try{
  await boss.start();started=true;
  const snapshot=await inspectIntelligenceSchedule(root);
  if(snapshot.grant?.state!=='approved'){
   // Do not touch unknown or arbitrary queues. Revoke stale fixed schedule.
   await boss.createQueue(INTELLIGENCE_QUEUE,{policy:'exclusive',retryLimit:0,expireInSeconds:120});
   await boss.unschedule(INTELLIGENCE_QUEUE);
   console.log('Scheduler idle: no active approval');return;
  }
  const grant=snapshot.grant;
  if((await bindIntelligenceJob(root)).revision!==grant.revision)throw Error('stale schedule grant');
  const configured=await startIntelligenceScheduleWorker(root,boss);
  if(!configured.scheduled){console.log('Scheduler idle: approval changed');return;}
  workerStarted=true;
  console.log('Scheduler ready: daily intelligence refresh 08:00 Asia/Shanghai');
  // A revoked/changed grant or installation stops the foreground process.
  // Actual publication remains fenced by the existing durable gate.
  while(!stopping){
   await delay(1000);
   if(stopping)break;
   const current=await inspectIntelligenceSchedule(root);
   if(current.grant?.state!=='approved'||current.grant.id!==grant.id||current.grant.revision!==grant.revision){stop('authorization changed');break;}
   try{if((await bindIntelligenceJob(root)).revision!==grant.revision){stop('installation changed');break;}}
   catch{failed=true;stop('installation unavailable');break;}
  }
 }finally{
  if(started){
   // Only one explicit worker per dedicated database is supported.
   // Unschedule before stopping; accepted in-flight work uses Kernel's gate.
   if(workerStarted)try{await boss.unschedule(INTELLIGENCE_QUEUE);}catch{failed=true;}
   try{await boss.stop();}catch{failed=true;}
  }
  process.off('SIGINT',interrupt);process.off('SIGTERM',interrupt);
  if(workerStarted)console.log('Scheduler stopped: '+signal);
 }
 if(failed)throw Error('scheduler requires operator inspection');
}
run().catch(()=>{console.error('Scheduler refused or stopped; inspect local approval, database role and task receipts.');process.exitCode=1;});
