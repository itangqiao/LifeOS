import {randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {mkdir,lstat,realpath,open,writeFile,rename,rm,rmdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {bindIntelligenceJob,dispatchIntelligenceJob,INTELLIGENCE_QUEUE,INTELLIGENCE_DAILY_CRON,INTELLIGENCE_DAILY_ZONE,type IntelligenceJobBinding} from './kernel-scheduled-task.ts';
import type {TaskPublicationGate,DailyTaskOptions} from './kernel-intelligence-task.ts';
import type {ReleaseReport} from '../../plugins/ai-intelligence/src/releases.ts';

const uuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const idPattern=new RegExp('^'+uuid+'$'),revPattern=new RegExp('^'+uuid+':'+uuid+'$');
const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
type Grant={schema:1;id:string;revision:string;state:'approved'|'revoked';approvedAt:string;updatedAt:string;lastDay:string|null;lastDelivery:string|null;scope?:'daily-local-inbox'};
type Delivery=IntelligenceJobBinding&{grantId:string};
const timestamp=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function parseGrant(v:unknown):Grant{
 const g=v as Grant;
 if(!g||typeof g!=='object'||Object.keys(g).length!==(g.scope===undefined?8:9)||(g.scope!==undefined&&g.scope!=='daily-local-inbox')||g.schema!==1||typeof g.id!=='string'||!idPattern.test(g.id)||typeof g.revision!=='string'||!revPattern.test(g.revision)||!['approved','revoked'].includes(g.state)||!timestamp(g.approvedAt)||!timestamp(g.updatedAt)||
  (g.lastDay!==null&&(typeof g.lastDay!=='string'||!dayPattern.test(g.lastDay)))||(g.lastDelivery!==null&&(typeof g.lastDelivery!=='string'||!idPattern.test(g.lastDelivery)))||(g.lastDay===null)!==(g.lastDelivery===null))throw Error('invalid schedule approval record');
 return g;
}
async function directory(root:string,create:boolean){
 const requested=resolve(root);let s;
 try{s=await lstat(requested);}catch(e){if(missing(e)&&!create)return null;throw e;}
 if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe scheduler root');
 const dir=join(await realpath(requested),'.kernel-scheduler');
 if(create)await mkdir(dir,{mode:0o700}).catch(e=>{if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;});
 try{
  const st=await lstat(dir);
  if(!st.isDirectory()||st.isSymbolicLink()||await realpath(dir)!==dir||(st.mode&0o077)!==0||(typeof process.getuid==='function'&&st.uid!==process.getuid()))throw Error('unsafe scheduler directory');
 }catch(e){if(missing(e)&&!create)return null;throw e;}
 return dir;
}
async function read(dir:string):Promise<Grant|null>{
 let fd;
 try{fd=await open(join(dir,'approval.json'),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);}
 catch(e){if(missing(e))return null;throw e;}
 try{
  const s=await fd.stat();
  if(!s.isFile()||s.nlink!==1||s.size>4096||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe schedule approval');
  return parseGrant(JSON.parse(await fd.readFile('utf8')));
 }finally{await fd.close();}
}
async function save(dir:string,g:Grant){
 const tmp=join(dir,'.tmp-'+randomUUID());
 try{await writeFile(tmp,JSON.stringify(parseGrant(g)),{mode:0o600,flag:'wx'});await rename(tmp,join(dir,'approval.json'));}
 finally{await rm(tmp,{force:true});}
}
async function locked<T>(root:string,create:boolean,fn:(dir:string)=>Promise<T>):Promise<T>{
 const dir=await directory(root,create);
 if(!dir)throw Error('schedule approval required');
 const lock=join(dir,'.lock');
 try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('scheduler approval busy or stale lock; inspect manually');throw e;}
 try{return await fn(dir);}
 finally{try{await rmdir(lock);}catch{try{console.warn('scheduler approval lock cleanup failed; inspect manually');}catch{/* diagnostic only */}}}
}
export async function inspectIntelligenceSchedule(root:string){
 const dir=await directory(root,false),grant=dir?await read(dir):null;
 return {task:'ai.intelligence.refresh' as const,cron:INTELLIGENCE_DAILY_CRON,timezone:INTELLIGENCE_DAILY_ZONE,grant,advisory:true as const};
}
export async function approveIntelligenceSchedule(root:string,expectedRevision:string,scope?:'daily-local-inbox',expectedPriorGrantId?:string|null){
 if(expectedPriorGrantId!==undefined&&expectedPriorGrantId!==null&&!idPattern.test(expectedPriorGrantId))throw Error('invalid prior schedule approval ID');
 if(scope!==undefined&&scope!=='daily-local-inbox')throw Error('invalid schedule scope');
 return locked(root,true,async dir=>{
  const binding=await bindIntelligenceJob(root),old=await read(dir);
  if(binding.revision!==expectedRevision)throw Error('stale schedule approval preview');
  if(expectedPriorGrantId!==undefined&&(old?.id??null)!==expectedPriorGrantId)throw Error('stale schedule approval preview');
  if(old?.state==='approved')throw Error('revoke existing schedule approval first');
  const now=new Date().toISOString();
  const next:Grant={schema:1,id:randomUUID(),revision:binding.revision,state:'approved',approvedAt:now,updatedAt:now,lastDay:old?.lastDay??null,lastDelivery:old?.lastDelivery??null,...(scope?{scope}:{})};
  await save(dir,next);return next;
 });
}
export async function revokeIntelligenceSchedule(root:string,grantId:string){
 return locked(root,false,async dir=>{
  const old=await read(dir);
  if(!old||old.id!==grantId)throw Error('exact schedule approval ID required');
  if(old.state==='revoked')return old;
  const next:Grant={...old,state:'revoked',updatedAt:new Date().toISOString()};
  await save(dir,next);return next;
 });
}
function payload(raw:unknown):Delivery{
 const x=raw as Delivery;
 if(!x||typeof x!=='object'||Object.keys(x).length!==3||x.task!=='ai.intelligence.refresh'||typeof x.revision!=='string'||!revPattern.test(x.revision)||typeof x.grantId!=='string'||!idPattern.test(x.grantId))throw Error('invalid authorized scheduled delivery');
 return {task:x.task,revision:x.revision,grantId:x.grantId};
}
async function current(root:string,dir:string,data:Delivery){
 const g=await read(dir);
 if(!g||g.state!=='approved'||g.id!==data.grantId||g.revision!==data.revision)throw Error('schedule authorization revoked or changed');
 if((await bindIntelligenceJob(root)).revision!==g.revision)throw Error('scheduled installation changed');
 return g;
}
/** Local daily slot at UTC+08. Missed occurrences are not backfilled.
 * The clock seam is host-only, for deterministic acceptance. */
function slot(now:Date){
 if(!Number.isFinite(now.getTime()))throw Error('invalid schedule clock');
 const local=new Date(now.getTime()+8*3600000);
 if(local.getUTCHours()!==8)throw Error('outside scheduled daily execution window');
 return local.toISOString().slice(0,10);
}
export async function dispatchAuthorizedIntelligenceJob(root:string,job:{id:string;data:unknown},collect?:()=>Promise<ReleaseReport>,clock=()=>new Date(),dailyFixture?:DailyTaskOptions,requireDaily=false){
 const id=job.id,data=payload(job.data);
 if(typeof id!=='string'||!idPattern.test(id))throw Error('invalid delivery ID');
 const day=slot(clock());
 const scope=await locked(root,false,async dir=>{
  const g=await current(root,dir,data);
  if(requireDaily&&g.scope!=='daily-local-inbox')throw Error('explicit daily report and inbox approval required');
  if(g.lastDay!==null&&g.lastDay>=day)throw Error('daily occurrence already claimed; no automatic replay');
  // Claim before any external collection. A failed or interrupted claim
  // consumes this day; never guess whether a previous writer published.
  await save(dir,{...g,lastDay:day,lastDelivery:id,updatedAt:new Date().toISOString()});
  return g.scope;
 });
 const gate:TaskPublicationGate=publish=>locked(root,false,async dir=>{
  const g=await current(root,dir,data);
  if(g.scope!==scope||g.lastDay!==day||g.lastDelivery!==id)throw Error('scheduled delivery claim changed');
  // Hold through the actual CAS. A completed revoke before this boundary
  // forbids publishing; an in-progress publication makes revoke busy.
  return publish();
 });
 return dispatchIntelligenceJob(root,{id,data:{task:data.task,revision:data.revision}},collect,gate,scope==='daily-local-inbox'?(dailyFixture??{}):undefined);
}
/** Thin pg-boss integration. Operator owns the dedicated database, installed
 * dependency, lifecycle and network identity. No dynamic queue or handler.
 * Revocation is authoritative in the local grant, even if a cron remains.
 * Stop/reconcile removes the schedule; workers never grant permissions. */
export type IntelligenceSchedulerQueue={
 createQueue:(name:string,options:{policy:'exclusive';retryLimit:number;expireInSeconds:number})=>Promise<unknown>;
 schedule:(name:string,cron:string,data:Delivery,options:{tz:string;missed:'skip';retryLimit:number})=>Promise<unknown>;
 unschedule:(name:string)=>Promise<unknown>;
 work:(name:string,options:{batchSize:number;pollingIntervalSeconds:number},handler:(jobs:{id:string;data:unknown}[])=>Promise<unknown>)=>Promise<unknown>;
};
export async function reconcileIntelligenceSchedule(root:string,boss:IntelligenceSchedulerQueue,requireDaily=false,expectedGrantId?:string){
 await boss.createQueue(INTELLIGENCE_QUEUE,{policy:'exclusive',retryLimit:0,expireInSeconds:120});
 const dir=await directory(root,false);
 if(!dir){await boss.unschedule(INTELLIGENCE_QUEUE);return {scheduled:false};}
 return locked(root,false,async path=>{
  const g=await read(path);
  if(expectedGrantId!==undefined&&g?.id!==expectedGrantId)return {scheduled:false};
  if(!g||g.state!=='approved'||(requireDaily&&g.scope!=='daily-local-inbox')){await boss.unschedule(INTELLIGENCE_QUEUE);return {scheduled:false};}
  const binding=await bindIntelligenceJob(root);
  if(binding.revision!==g.revision){await boss.unschedule(INTELLIGENCE_QUEUE);return {scheduled:false};}
  await boss.schedule(INTELLIGENCE_QUEUE,INTELLIGENCE_DAILY_CRON,{...binding,grantId:g.id},{tz:INTELLIGENCE_DAILY_ZONE,missed:'skip',retryLimit:0});
  return {scheduled:true};
 });
}
export async function startIntelligenceScheduleWorker(root:string,boss:IntelligenceSchedulerQueue,collect?:()=>Promise<ReleaseReport>,clock=()=>new Date(),dailyFixture?:DailyTaskOptions,requireDaily=false,expectedGrantId?:string){
 const configured=await reconcileIntelligenceSchedule(root,boss,requireDaily,expectedGrantId);
 if(!configured.scheduled)return configured;
 await boss.work(INTELLIGENCE_QUEUE,{batchSize:1,pollingIntervalSeconds:1},async jobs=>{
  if(jobs.length!==1)throw Error('one scheduled delivery required');
  return dispatchAuthorizedIntelligenceJob(root,jobs[0],collect,clock,dailyFixture,requireDaily);
 });
 return configured;
}
