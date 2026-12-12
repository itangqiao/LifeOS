// Explicit local process; use the same account and plugin store as the Shell.
// Never install dependencies, accept remote credentials, or enable a schedule.
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {mkdir,lstat,readFile,realpath,rmdir} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {readWorkerConfiguration,assertPrivateWorkerDirectory,workerConnectionOptions,assertWorkerDatabaseIdentity,WORKER_IDENTITY_SQL,QUEUE_SCHEMA,QUEUE_VERSION} from '../src/supervisor/kernel-worker-config.ts';
import {inspectIntelligenceSchedule,startIntelligenceScheduleWorker,reconcileIntelligenceSchedule} from '../src/supervisor/kernel-schedule-authority.ts';
import {bindIntelligenceJob,INTELLIGENCE_QUEUE} from '../src/supervisor/kernel-scheduled-task.ts';

async function loadDependencies(c){
 const dir=c.dependencyDirectory,lockPath=join(dir,'package-lock.json'),st=await lstat(lockPath);
 if(!st.isFile()||st.isSymbolicLink()||st.size>2*1024*1024||st.nlink!==1)throw Error('reviewed npm lockfile required');
 const lock=JSON.parse(await readFile(lockPath,'utf8')),entry=lock.packages?.['node_modules/pg-boss'];
 if(lock.lockfileVersion!==3||lock.packages?.['']?.dependencies?.['pg-boss']!==QUEUE_VERSION||entry?.version!==QUEUE_VERSION||typeof entry.integrity!=='string'||!entry.integrity.startsWith('sha512-'))throw Error('pinned pg-boss lockfile required');
 const require=createRequire(join(dir,'package.json')),main=await realpath(require.resolve('pg-boss'));
 const packageDir=join(dir,'node_modules','pg-boss');
 if(!main.startsWith(packageDir+'/'))throw Error('unexpected pg-boss module location');
 const meta=JSON.parse(await readFile(join(packageDir,'package.json'),'utf8'));
 if(meta.version!==QUEUE_VERSION||meta.license!=='MIT')throw Error('unexpected pg-boss version or license');
 const {PgBoss}=await import(pathToFileURL(main).href);
 const pgRequire=createRequire(main),pgMain=await realpath(pgRequire.resolve('pg'));
 if(!pgMain.startsWith(join(dir,'node_modules')+'/'))throw Error('unexpected PostgreSQL driver location');
 const {Client}=pgRequire('pg');
 return {PgBoss,Client};
}
async function checkDatabase(Client,c,options){
 const client=new Client(options);
 try{await client.connect();const result=await client.query(WORKER_IDENTITY_SQL);assertWorkerDatabaseIdentity(result.rows,c);}
 finally{await client.end();}
}
async function withWorkerLock(root,fn){
 const dir=join(root,'.kernel-scheduler');await mkdir(dir,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});await assertPrivateWorkerDirectory(dir);
 const lock=join(dir,'.worker-lock');
 try{await mkdir(lock,{mode:0o700});}catch(e){if(e.code==='EEXIST')throw Error('worker already running or stale lock; verify process manually');throw e;}
 let retained=false;
 try{return await fn(()=>{retained=true;});}finally{if(!retained){try{await rmdir(lock);}catch{console.warn('worker lock cleanup failed; inspect manually');}}}
}
const emit=(state,extra={})=>console.log(JSON.stringify({state,...extra}));
async function main(){
 const [command,path,confirmation,...rest]=process.argv.slice(2);
 if(rest.length||!path||!['check','run','reconcile'].includes(command)||(command==='check'?confirmation!==undefined:confirmation!=='--confirm-local-worker'))throw Error('Usage: kernel-intelligence-worker.mjs check <absolute-config> | run|reconcile <absolute-config> --confirm-local-worker');
 // pg may consult these ambient parameters, even with explicit host/user.
 if(Object.keys(process.env).some(k=>/^PG[A-Z_]+$/.test(k)))throw Error('clear ambient PostgreSQL environment variables');
 const c=await readWorkerConfiguration(path),{PgBoss,Client}=await loadDependencies(c),options=workerConnectionOptions(c);
 await checkDatabase(Client,c,options);
 if(command==='check'){emit('checked',{database:'lifeos_queue',version:QUEUE_VERSION});return;}
 await withWorkerLock(c.pluginRoot,async retainLock=>{
  const boss=new PgBoss({...options,schema:QUEUE_SCHEMA,max:4,cronMonitorIntervalSeconds:30});
  let stopping=false,reason='operator-stop',fatal=false,started=false;
  const stop=()=>{stopping=true;};
  const onError=()=>{fatal=true;reason='queue-error';stopping=true;};
  boss.on('error',onError);process.on('SIGINT',stop);process.on('SIGTERM',stop);
  try{
   await boss.start();started=true;
   if(stopping)return;
   if(command==='reconcile'){
    const configured=await reconcileIntelligenceSchedule(c.pluginRoot,boss);
    emit('reconciled',configured);return;
   }
   const before=await inspectIntelligenceSchedule(c.pluginRoot);
   if(!before.grant||before.grant.state!=='approved'){
    await boss.unschedule(INTELLIGENCE_QUEUE);emit('inactive',{reason:'approval-required'});return;
   }
   const binding=await bindIntelligenceJob(c.pluginRoot);
   if(binding.revision!==before.grant.revision){
    await boss.unschedule(INTELLIGENCE_QUEUE);emit('inactive',{reason:'installation-changed'});return;
   }
   const daily=before.grant.scope==='daily-local-inbox';
   const configured=await startIntelligenceScheduleWorker(c.pluginRoot,boss,undefined,undefined,undefined,daily,before.grant.id);
   if(!configured.scheduled){emit('inactive',{reason:'approval-changed'});return;}
   emit('running',{task:'ai.intelligence.refresh',scope:daily?'daily-local-inbox':'refresh',cron:before.cron,timezone:before.timezone});
   // Poll only the authority; pg-boss owns all scheduling and queue timers.
   // On revoke/installation change, stop this worker rather than silently
   // adopting a fresh approval. Publication gate already fences in-flight work.
   while(!stopping){
    await delay(1000);if(stopping)break;
    const now=await inspectIntelligenceSchedule(c.pluginRoot);
    if(now.grant?.state!=='approved'||now.grant.id!==before.grant.id){
     reason='approval-changed';await boss.unschedule(INTELLIGENCE_QUEUE);break;
    }
    try{
     if((await bindIntelligenceJob(c.pluginRoot)).revision!==before.grant.revision){
      reason='installation-changed';await boss.unschedule(INTELLIGENCE_QUEUE);break;
     }
    }catch{
     // A transient lock is conservatively a stop, not a grant. Do not
     // re-register/unschedule based on ambiguous catalog evidence.
     reason='installation-unconfirmed';fatal=true;break;
    }
   }
  }finally{
   process.off('SIGINT',stop);process.off('SIGTERM',stop);
   if(started){try{await boss.stop();}catch(e){retainLock();throw e;}}
   else retainLock();
  }
  if(command==='run')emit('stopped',{reason});
  if(fatal)process.exitCode=1;
 });
}
main().catch(()=>{console.error('Worker operation failed; inspect private configuration, database identity, approval and locks.');process.exitCode=1;});
