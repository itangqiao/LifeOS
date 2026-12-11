import {PgBoss} from 'pg-boss';
import pg from 'pg';
import {constants} from 'node:fs';
import {open,mkdir,lstat,realpath,rmdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {inspectIntelligenceSchedule,reconcileIntelligenceSchedule,dispatchAuthorizedIntelligenceJob} from '../../src/supervisor/kernel-schedule-authority.ts';
import {INTELLIGENCE_QUEUE} from '../../src/supervisor/kernel-scheduled-task.ts';
async function secret(path){
 if(!path)throw Error('LIFEOS_QUEUE_PASSWORD_FILE required');
 const fd=await open(resolve(path),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{const s=await fd.stat();if(!s.isFile()||s.nlink!==1||s.size<1||s.size>512||(s.mode&0o077)!==0||(process.getuid&&s.uid!==process.getuid()))throw Error('unsafe queue password file');
 const v=(await fd.readFile('utf8')).replace(/\r?\n$/,'');if(!v||/[\r\n\0]/.test(v))throw Error('invalid queue password');return v;}finally{await fd.close();}
}
async function audit(config){
 const client=new pg.Client(config);try{await client.connect();const r=(await client.query(`
 SELECT current_database()='lifeos_queue' AND session_user='lifeos_queue' AND current_user='lifeos_queue' AS identity,
 current_setting('server_version_num')::int BETWEEN 170000 AND 179999 AS version,
 NOT (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR r.rolbypassrls) AND r.rolcanlogin AND NOT r.rolinherit AS flags,
 NOT EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid) AS memberships,
 d.datdba<>r.oid AND has_database_privilege(current_database(),'CONNECT') AND has_database_privilege(current_database(),'CREATE') AND NOT has_database_privilege(current_database(),'TEMP') AS database,
 NOT has_schema_privilege('public','CREATE') AND NOT EXISTS(SELECT 1 FROM pg_namespace n WHERE n.nspname='lifeos_jobs' AND n.nspowner<>r.oid) AS schemas
 FROM pg_roles r JOIN pg_database d ON d.datname=current_database() WHERE r.rolname=current_user`)).rows;
 if(r.length!==1||Object.values(r[0]).some(v=>v!==true))throw Error('dedicated queue database or role baseline refused');
 }finally{await client.end();}
}
async function main(){
 if(process.argv.length!==3||process.argv[2]!=='--confirm-local-daily-worker')throw Error('explicit local daily worker confirmation required');
 const root=resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store'),s=await lstat(root);
 if(!s.isDirectory()||s.isSymbolicLink()||await realpath(root)!==root||(s.mode&0o077)!==0||(process.getuid&&s.uid!==process.getuid()))throw Error('private canonical plugin store required');
 const approval=(await inspectIntelligenceSchedule(root)).grant;
 if(approval?.state!=='approved'||approval.scope!=='daily-local-inbox')throw Error('explicit daily report and inbox approval required');
 const port=Number(process.env.LIFEOS_QUEUE_PORT??'54329');if(!Number.isInteger(port)||port<1024||port>65535)throw Error('invalid loopback queue port');
 const config={host:'127.0.0.1',port,database:'lifeos_queue',user:'lifeos_queue',password:await secret(process.env.LIFEOS_QUEUE_PASSWORD_FILE),ssl:false,connectionTimeoutMillis:5000,statement_timeout:10000,application_name:'lifeos-daily-worker',options:''};
 const lock=join(root,'.kernel-daily-worker.lock');try{await mkdir(lock,{mode:0o700});}catch(e){if(e.code==='EEXIST')throw Error('daily worker busy or stale lock; verify owner manually');throw e;}
 let boss,started=false,touched=false,working=false,stopping=false,clean=true,failed=false;const active=new Set();
 const stop=()=>{stopping=true;};process.on('SIGINT',stop);process.on('SIGTERM',stop);
 try{
  await audit(config);
  if(stopping)return;
  boss=new PgBoss({...config,schema:'lifeos_jobs',max:4});
  boss.on('error',()=>{console.error('Queue service error; stopping without replay');failed=true;stop();});
  await boss.start();started=true;touched=true;
  if(!(await reconcileIntelligenceSchedule(root,boss,true)).scheduled)throw Error('daily approval no longer effective');
  await boss.work(INTELLIGENCE_QUEUE,{batchSize:1,pollingIntervalSeconds:1},async jobs=>{
   if(stopping||jobs.length!==1)throw Error('daily worker stopping or invalid delivery');
   const job=dispatchAuthorizedIntelligenceJob(root,jobs[0],undefined,undefined,undefined,true);
   active.add(job);try{return await job;}finally{active.delete(job);}
  });working=true;
  console.log('LifeOS daily worker ready; Beijing 08:00; local report and inbox');
  while(!stopping){
   await delay(1000);
   if(stopping)break;
   const g=(await inspectIntelligenceSchedule(root)).grant;
   if(g?.state!=='approved'||g.scope!=='daily-local-inbox'||g.id!==approval.id||g.revision!==approval.revision)stop();
  }
 }catch{failed=true;console.error('Daily worker failed; inspect local approval, database and authoritative receipts.');}
 finally{
  // A confirmed stop drains already admitted work; accepted cancellation or
  // revoked grant still prevents publication. Never infer cleanup on failure.
  stopping=true;
  if(started){
   if(touched)try{await boss.unschedule(INTELLIGENCE_QUEUE);}catch{clean=false;}
   if(working)try{await boss.offWork(INTELLIGENCE_QUEUE);}catch{clean=false;}
   await Promise.allSettled([...active]);
   try{await boss.stop();}catch{clean=false;}
  }else if(boss)clean=false;
  if(clean){try{await rmdir(lock);}catch{clean=false;}}
  if(!clean){console.error('Worker cleanup unconfirmed; verify process and queue before manual lock recovery.');failed=true;}
  if(failed)process.exitCode=1;else console.log('LifeOS daily worker stopped');
  process.off('SIGINT',stop);process.off('SIGTERM',stop);
 }
}
main().catch(()=>{console.error('Daily worker refused startup; check explicit approval, private store, secret and loopback config.');process.exitCode=1;});
