import {randomUUID} from 'node:crypto';
import {mkdir,lstat,realpath,readdir,readFile,writeFile,rename,rmdir,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {FilesystemSupervisor} from './filesystem.ts';
import {withCatalogWriteLock} from './catalog-write-lock.ts';
import {collectDailyObservations,publishDailyObservations} from '../../plugins/ai-intelligence/src/daily-task.ts';
import {collectMembership} from '../../plugins/ai-intelligence/src/membership.ts';
import {requireDay} from '../../plugins/ai-intelligence/src/daily-digest.ts';
import {refreshIntelligenceResilient} from '../../plugins/ai-intelligence/src/refresh.ts';
import {collectFullIntelligence} from '../../plugins/ai-intelligence/src/full-collection.ts';
import {loadMembershipView} from '../../plugins/ai-intelligence/src/membership-integration.ts';
import {loadHistoryDashboard} from '../../plugins/ai-intelligence/src/history-dashboard.ts';
import type {ReleaseReport} from '../../plugins/ai-intelligence/src/releases.ts';
import intelligenceManifest from '../../plugins/ai-intelligence/manifest.json' with {type:'json'};

const task='ai.intelligence.refresh' as const,plugin='ai.intelligence';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hex=/^[a-f0-9]{64}$/;
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
type Plan={id:string;token:string;sha256:string};
type TaskBase={schema:1;id:string;task:typeof task;pluginId:typeof plugin;startedAt:string;expectedSha256:string;mode?:'daily'};
export type DailyTaskOptions={membership?:typeof collectMembership};
type DailySummary={day:string;status:'complete'|'partial';successes:number;total:number;published:number;existing:number};
export type TaskReceipt=TaskBase&({state:'running';phase?:'collecting'|'cancel-requested'|'publishing'}|{state:'unconfirmed'|'cancelled';finishedAt:string}|{state:'succeeded';finishedAt:string;changed:boolean;sha256:string;checkedAt:string;changeCount:number;historicalSources:number;daily?:DailySummary});
const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function parseReceipt(v:unknown):TaskReceipt{
 const x=v as TaskReceipt;
 if(!x||typeof x!=='object'||x.schema!==1||typeof x.id!=='string'||!uuid.test(x.id)||x.task!==task||x.pluginId!==plugin||!date(x.startedAt)||!hex.test(x.expectedSha256))throw Error('invalid kernel task receipt');
 const keys=['schema','id','task','pluginId','startedAt','expectedSha256','state'];
 if(x.mode!==undefined){if(x.mode!=='daily')throw Error('invalid task mode');keys.push('mode');}
 if(x.state==='succeeded'){
  keys.push('finishedAt','changed','sha256','checkedAt','changeCount','historicalSources');
  if(x.mode==='daily'){
   const d=x.daily;if(!d||Object.keys(d).length!==6||typeof d.day!=='string'||requireDay(d.day)!==d.day||!['complete','partial'].includes(d.status)||![d.successes,d.total,d.published,d.existing].every(n=>Number.isSafeInteger(n)&&n>=0)||d.successes<1||d.successes>d.total||d.total>16||(d.status==='complete')!==(d.successes===d.total))throw Error('invalid daily task result');keys.push('daily');
  }else if(x.daily!==undefined)throw Error('unexpected daily result');
  if(!date(x.finishedAt)||!date(x.checkedAt)||typeof x.changed!=='boolean'||!hex.test(x.sha256)||!Number.isSafeInteger(x.changeCount)||x.changeCount<0||!Number.isSafeInteger(x.historicalSources)||x.historicalSources<0||x.historicalSources>6)throw Error('invalid kernel task result');
 }else if(x.state==='unconfirmed'||x.state==='cancelled'){
  keys.push('finishedAt');if(!date(x.finishedAt))throw Error('invalid kernel task completion');
 }else if(x.state==='running'){
  if(x.phase!==undefined){if(!['collecting','cancel-requested','publishing'].includes(x.phase))throw Error('invalid kernel task phase');keys.push('phase');}
 }else throw Error('invalid kernel task state');
 if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw Error('unexpected kernel task receipt field');
 return x;
}
async function privateDirectory(path:string){
 const s=await lstat(path);
 if(!s.isDirectory()||s.isSymbolicLink()||await realpath(path)!==path||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe kernel task directory');
}
async function directory(staticRoot:string,create:boolean){
 const requested=resolve(staticRoot);let st;
 try{st=await lstat(requested);}catch(e){if(missing(e)&&!create)return null;throw e;}
 if(!st.isDirectory()||st.isSymbolicLink())throw Error('unsafe kernel task root');
 const root=await realpath(requested),dir=join(root,'.kernel-tasks');
 if(create)await mkdir(dir,{mode:0o700}).catch(e=>{if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;});
 try{await privateDirectory(dir);}catch(e){if(missing(e)&&!create)return null;throw e;}
 return dir;
}
async function records(dir:string){
 const names=await readdir(dir);if(names.length>502)throw Error('kernel task history capacity exceeded');
 const result:TaskReceipt[]=[];
 for(const name of names.sort()){
  if(name==='.lock'||name==='.control-lock'){try{await privateDirectory(join(dir,name));}catch(e){if(!missing(e))throw e;}continue;}
  if(!name.endsWith('.json')||!uuid.test(name.slice(0,-5)))throw Error('unexpected kernel task artifact; inspect before recovery');
  const p=join(dir,name),s=await lstat(p);
  if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>4096||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe kernel task receipt');
  const row=parseReceipt(JSON.parse(await readFile(p,'utf8')));
  if(name!==row.id+'.json')throw Error('kernel task receipt identity mismatch');
  result.push(row);
 }
 return result.sort((a,b)=>b.startedAt.localeCompare(a.startedAt)||a.id.localeCompare(b.id));
}
async function save(dir:string,row:TaskReceipt){
 const temp=join(dir,'.tmp-'+randomUUID());
 try{await writeFile(temp,JSON.stringify(parseReceipt(row)),{flag:'wx',mode:0o600});await rename(temp,join(dir,row.id+'.json'));}
 finally{await rm(temp,{force:true});}
}
export async function listKernelTasks(staticRoot:string){
 const dir=await directory(staticRoot,false);
 return dir?records(dir):[];
}
async function observeLock(dir:string,name='.lock'){
 try{await privateDirectory(join(dir,name));return true;}
 catch(e){if(missing(e))return false;throw e;}
}
type TaskSummaryBase=Pick<TaskBase,'id'|'task'|'pluginId'|'startedAt'|'mode'>;
type TaskSummary=TaskSummaryBase&(
 {state:'running';phase:'collecting'|'cancel-requested'|'publishing'|'unknown';finishedAt?:never}|
 {state:'cancelled'|'unconfirmed';finishedAt:string;phase?:never}|
 {state:'succeeded';finishedAt:string;phase?:never;checkedAt:string;changed:boolean;changeCount:number;historicalSources:number;daily?:DailySummary}
);
function summarizeTask(r:TaskReceipt):TaskSummary{
 const base={id:r.id,task:r.task,pluginId:r.pluginId,startedAt:r.startedAt,...(r.mode?{mode:r.mode}:{})};
 if(r.state==='running')return {...base,state:r.state,phase:r.phase??'unknown'};
 if(r.state==='succeeded')return {...base,state:r.state,finishedAt:r.finishedAt,checkedAt:r.checkedAt,changed:r.changed,changeCount:r.changeCount,historicalSources:r.historicalSources,...(r.daily?{daily:r.daily}:{})};
 return {...base,state:r.state,finishedAt:r.finishedAt};
}
export async function observeKernelTasks(staticRoot:string){
 const dir=await directory(staticRoot,false);
 const before=dir?(await observeLock(dir)||await observeLock(dir,'.control-lock')):false,rows=dir?await records(dir):[],after=dir?(await observeLock(dir)||await observeLock(dir,'.control-lock')):false;
 return {checkedAt:new Date().toISOString(),advisory:true as const,locked:before||after,total:rows.length,
  running:rows.filter(r=>r.state==='running').length,unconfirmed:rows.filter(r=>r.state==='unconfirmed').length,
  records:rows.slice(0,100).map(summarizeTask)};
}
export type KernelTaskSnapshot=Awaited<ReturnType<typeof observeKernelTasks>>;
/** A short separate control lock serializes cancellation and the irreversible
 * publication boundary. Never remove a stale lock automatically. */
async function withControl<T>(dir:string,fn:()=>Promise<T>):Promise<T>{
 const lock=join(dir,'.control-lock'),deadline=Date.now()+1000;
 for(;;){
  try{await mkdir(lock,{mode:0o700});break;}
  catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;if(Date.now()>=deadline)throw Error('kernel task control busy or stale lock');await new Promise(r=>setTimeout(r,25));}
 }
 try{return await fn();}
 finally{try{await rmdir(lock);}catch{try{console.warn('kernel task control lock cleanup failed; inspect before recovery');}catch{/* diagnostic only */}}}
}
async function currentRunning(dir:string,id:string){
 const all=await records(dir),running=all.filter(r=>r.state==='running');
 const row=running[0];
 if(running.length!==1||!row||row.id!==id||row.state!=='running')throw Error('current running task required');
 return row;
}
/** Accepted cancellation forbids subsequent publication by this task.
 * Existing network requests may finish; this is cooperative cancellation,
 * not a promise to interrupt the collector or undo an earlier commit. */
export async function requestIntelligenceTaskCancellation(staticRoot:string,id:string){
 if(typeof id!=='string'||!uuid.test(id))throw Error('exact task ID required');
 const dir=await directory(staticRoot,false);
 if(!dir)throw Error('task history not found');
 return withControl(dir,async()=>{
  if(!await observeLock(dir))throw Error('active task lock required');
  const row=await currentRunning(dir,id);
  if(row.phase==='cancel-requested')return {id,state:'cancel-requested' as const};
  if(row.phase!=='collecting')throw Error('task publication started or phase unknown; cancellation refused');
  await save(dir,{...row,phase:'cancel-requested'});
  return {id,state:'cancel-requested' as const};
 });
}
class CancelBeforePublish extends Error{}

/** An operator verifies that the old writer is gone and explicitly removes
 * its stale lock before using this entry. Never steal a lock, mark success
 * from a page hash, retry network collection or mutate the business page.
 * All receipt changes require the same task lock as runIntelligenceTask. */
export async function recoverIntelligenceTask(staticRoot:string,id:string){
 if(typeof id!=='string'||!uuid.test(id))throw Error('exact task ID required');
 const dir=await directory(staticRoot,false);
 if(!dir)throw Error('task history not found');
 const lock=join(dir,'.lock');
 try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('kernel task busy or stale lock; inspect before recovery');throw e;}
 try{
  return await withControl(dir,async()=>{
  const all=await records(dir),row=all.find(r=>r.id===id);
  if(!row)throw Error('task receipt not found');
  if(row.state!=='running')throw Error('only an interrupted running receipt can be recovered');
  if(all.filter(r=>r.state==='running').length!==1)throw Error('ambiguous running task receipts; inspect manually');
  const {phase:_,...base}=row;
  const next:TaskReceipt={...base,state:'unconfirmed',finishedAt:new Date().toISOString()};
  await save(dir,next);
  return next;
  });
 }finally{
  try{await rmdir(lock);}catch{try{console.warn('kernel task lock cleanup failed; inspect before recovery');}catch{/* diagnostic only */}}
 }
}
/** Bind the existing refresher's own plan to the caller's explicit preview.
 * Its original page CAS protects against disable, reinstall and concurrent
 * content changes. Never hold the global catalog lock across network I/O. */
export type TaskPublicationGate=<T>(publish:()=>Promise<T>)=>Promise<T>;
class BoundRefreshSupervisor extends FilesystemSupervisor{
 private expected:Plan;
 private beforePublish?:()=>Promise<void>;
 private gate?:TaskPublicationGate;
 constructor(root:string,expected:Plan,gate?:TaskPublicationGate){super(root);this.expected=expected;this.gate=gate;}
 bindPublication(check:()=>Promise<void>){this.beforePublish=check;}
 override async refreshStaticPage(bytes:Buffer,expected:{token:string;sha256:string}){
  if(!this.beforePublish)throw Error('task publication guard missing');
  const publish=async()=>{await this.beforePublish!();return super.refreshStaticPage(bytes,expected);};
  return this.gate?this.gate(publish):publish();
 }
 override async staticRefreshPlan(id:string){
  const current=await super.staticRefreshPlan(id);
  if(id!==plugin||current.token!==this.expected.token||current.sha256!==this.expected.sha256)throw Error('stale kernel task plan; refresh preview');
  return current;
 }
}
export async function planIntelligenceTask(staticRoot:string){
 // Concurrent workspace and schedule reads can briefly own the static lock.
 // Only preview acquisition waits; execution and publication gates are unchanged.
 const plan=await new FilesystemSupervisor(staticRoot,undefined,undefined,500).staticRefreshPlan(plugin);
 return {task,...plan};
}
/** Trusted local operator entry, one fixed in-repo handler. No caller-supplied
 * command, URL, file path, manifest or task code. The optional collector is
 * a host-only deterministic test seam, never exposed through CLI or HTTP. */
export async function runIntelligenceTask(staticRoot:string,expected:Plan,collect?:()=>Promise<ReleaseReport>,executionId?:string,publicationGate?:TaskPublicationGate,daily?:DailyTaskOptions){
 if(daily&&!publicationGate)throw Error('daily task requires schedule publication authority');
 if(executionId!==undefined&&(typeof executionId!=='string'||!uuid.test(executionId)))throw Error('invalid task execution identity');
 if(expected.id!==plugin||!hex.test(expected.token)||!hex.test(expected.sha256))throw Error('exact intelligence refresh plan required');
 const bound={...expected};
 const manager=new BoundRefreshSupervisor(staticRoot,bound,daily?undefined:publicationGate);
 await manager.staticRefreshPlan(plugin);
 const dir=(await directory(staticRoot,true))!,lock=join(dir,'.lock');
 try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('kernel task busy or stale lock; inspect before recovery');throw e;}
 try{
  const previous=await records(dir);
  if(executionId&&previous.some(x=>x.id===executionId))throw Error('task execution identity already recorded; inspect existing receipt');
  if(previous.length>=500)throw Error('kernel task history capacity exceeded');
  if(previous.some(x=>x.state==='running'))throw Error('unresolved kernel task; inspect before recovery');
  await manager.staticRefreshPlan(plugin);
  const manifest=intelligenceManifest;
  const row:TaskBase={schema:1,id:executionId??randomUUID(),task,pluginId:plugin,startedAt:new Date().toISOString(),expectedSha256:bound.sha256,...(daily?{mode:'daily' as const}:{})};
  await withControl(dir,()=>save(dir,{...row,state:'running',phase:'collecting'}));
  const beginPublication=()=>withControl(dir,async()=>{
   const active=await currentRunning(dir,row.id);
   if(active.phase==='cancel-requested')throw new CancelBeforePublish('task cancelled before publication');
   if(active.phase!=='collecting')throw Error('task publication phase mismatch');
   await save(dir,{...active,phase:'publishing'});
  });
  manager.bindPublication(daily?()=>withControl(dir,async()=>{if((await currentRunning(dir,row.id)).phase!=='publishing')throw Error('daily publication phase mismatch');}):beginPublication);
  try{
   let summary:DailySummary|undefined;
   let result:Awaited<ReturnType<typeof refreshIntelligenceResilient>>;
   if(daily){
    // Collect exactly once outside the authority/lifecycle locks. Cancel or
    // revoke before the commit boundary prevents every archive/inbox/page write.
    const observations=await collectDailyObservations({products:collect??collectFullIntelligence,membership:daily.membership??collectMembership});
    const {product}=observations;
    result=await publicationGate!(async()=>{
     await beginPublication();
     const root=join(await realpath(resolve(staticRoot)),'.kernel-daily');
     const report=await publishDailyObservations({root,publishInbox:true,gate:commit=>withCatalogWriteLock(staticRoot,async()=>{
      await manager.staticRefreshPlan(plugin);
      // Check any retained paths before the existing gated A writer enters.
      for(const path of [root,...['product-history','membership-history','reports','inbox','review'].map(n=>join(root,n))]){
       try{await privateDirectory(path);}catch(e){if(!missing(e))throw e;}
      }
      return commit();
     })},observations);
     if(report.status==='unavailable'||!report.inbox||report.inbox.some(i=>i.status!=='complete'))throw Error('daily collection or inbox incomplete; retained artifacts require inspection');
     const inbox=report.inbox.filter(i=>i.status==='complete');
     summary={day:report.day,status:report.status,successes:report.successes,total:report.total,published:inbox.reduce((n,i)=>n+i.published,0),existing:inbox.reduce((n,i)=>n+i.existing,0)};
     // The grant stays locked across the page CAS; the catalog lock above
     // was released so the normal CAS can acquire it without deadlocking.
     const products=join(root,'product-history'),membership=join(root,'membership-history');
     const [view,history]=await Promise.all([loadMembershipView(membership),loadHistoryDashboard({products,membership,inbox:join(root,'inbox'),ledger:join(root,'review')})]);
     return refreshIntelligenceResilient(manager,manifest,async()=>product,view,history);
    });
   }else{
    const membership=collect?undefined:await loadMembershipView(),history=collect?undefined:await loadHistoryDashboard();
    result=await refreshIntelligenceResilient(manager,manifest,collect??collectFullIntelligence,membership,history);
   }
   const historicalSources=result.sources.reduce((n,s)=>n+Number(s.latest.status==='historical')+Number(s.recent.status==='historical'),0)+Number(result.chatgpt?.status==='historical')+Number(result.models?.status==='historical');
   const done:TaskReceipt={...row,state:'succeeded',finishedAt:new Date().toISOString(),changed:result.changed,sha256:result.sha256,checkedAt:result.checkedAt,changeCount:result.changeCount,historicalSources,...(summary?{daily:summary}:{})};
   await withControl(dir,async()=>{
    const active=await currentRunning(dir,row.id);
    if(active.phase!=='publishing')throw Error('task publication state unconfirmed');
    await save(dir,done);
   });return done;
  }catch{
   // A failure can happen after the refresh CAS committed. Do not label it
   // a definite rollback, save raw source errors or blindly retry.
   return await withControl(dir,async()=>{
    const active=await currentRunning(dir,row.id);
    const terminal:TaskReceipt={...row,state:active.phase==='cancel-requested'?'cancelled':'unconfirmed',finishedAt:new Date().toISOString()};
    await save(dir,terminal);return terminal;
   });
  }
 }finally{
  try{await rmdir(lock);}catch{try{console.warn('kernel task lock cleanup failed; inspect before recovery');}catch{/* diagnostic only */}}
 }
}
