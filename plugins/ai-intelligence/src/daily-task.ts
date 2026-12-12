import { mkdir,lstat,realpath,rmdir } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { collectFullIntelligence } from './full-collection.ts';
import { collectMembership } from './membership.ts';
import { appendProductAttempt,readProductHistory } from './product-history.ts';
import { appendMembershipAttempt,readMembershipHistory,writeMembershipReport } from './membership-history.ts';
import { publishLocalInbox } from './local-inbox.ts';
import { buildDailyDigest,observationDay,renderDailyDigest,requireDay,type DailyDigest } from './daily-digest.ts';
export type DailyTaskStage='collect'|'archive'|'report';
export type DailyTaskProgress={stage:DailyTaskStage;state:'started'|'completed'|'failed';completed:number;total:3};
type Collectors={products:typeof collectFullIntelligence;membership:typeof collectMembership;now?:()=>Date};
const collectors:Collectors={products:collectFullIntelligence,membership:collectMembership};
async function directory(path:string){
 await mkdir(path,{recursive:true,mode:0o700});const s=await lstat(path);
 if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe daily task directory');
 return realpath(path);
}
export type LocalPublication={day:string;status:'complete';published:number;existing:number;truncated:boolean}|{day:string;status:'failed';reason:'local-inbox-write-failed';truncated:boolean};
async function publishDay(root:string,digest:DailyDigest,now?:()=>Date):Promise<LocalPublication>{
 try{
  const result=await publishLocalInbox(join(root,'inbox'),digest,true,now);
  return {day:digest.day,status:'complete',...result,truncated:digest.truncated};
 }catch{
  // Do not guess how many receipts were committed before the failure.
  return {day:digest.day,status:'failed',reason:'local-inbox-write-failed',truncated:digest.truncated};
 }
}
async function acquireTaskLock(root:string){
 const lock=join(root,'.daily-task.lock');
 try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('daily task busy; verify owner before removing stale lock');throw e;}
 return lock;
}
/** Offline replay uses the same task lock, and never calls a collector.
 * The selected day is reconstructed from the retained, validated archives. */
export async function replayTaskInbox(options:{root:string;day:string;confirmed:boolean},now?:()=>Date){
 if(options.confirmed!==true)throw Error('explicit local inbox confirmation required');
 const day=requireDay(options.day),p=resolve(options.root),s=await lstat(p);
 if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe daily task directory');
 const root=await realpath(p),lock=await acquireTaskLock(root);
 try{
  const digest=buildDailyDigest(day,await readProductHistory(join(root,'product-history')),await readMembershipHistory(join(root,'membership-history')));
  if(!digest.productAttempts&&!digest.membershipAttempts)throw Error('no archived observations for selected day');
  return await publishDay(root,digest,now);
 }finally{await rmdir(lock);}
}
type DailyObservations={product:Awaited<ReturnType<typeof collectFullIntelligence>>;membership:Awaited<ReturnType<typeof collectMembership>>};
type TaskDirectories={products:string;members:string;reports:string};
type Progress=(stage:DailyTaskStage,state:DailyTaskProgress['state'],completed:number)=>void;
/** Collection is memory-only. A trusted host must acquire its execution
 * authorization and durable claim before calling this function. */
export async function collectDailyObservations(deps:Collectors=collectors):Promise<DailyObservations>{
 const [product,membership]=await Promise.all([deps.products(),deps.membership()]);
 return {product,membership};
}
async function taskDirectories(root:string):Promise<TaskDirectories>{
 return {products:await directory(join(root,'product-history')),members:await directory(join(root,'membership-history')),reports:await directory(join(root,'reports'))};
}
/** One shared persistence implementation for explicit CLI and future Kernel
 * gated publication. All writes happen under the existing daily task lock. */
async function persistDailyObservations(root:string,dirs:TaskDirectories,observations:DailyObservations,publishInbox:boolean,notify:Progress,now?:()=>Date){
 const {products,members,reports}=dirs,{product,membership}=observations;
 notify('archive','started',1);
 // Independent immutable archives. Failure can leave a partial commit.
 await appendProductAttempt(products,product);
 await appendMembershipAttempt(members,membership);
 notify('archive','completed',2);
 notify('report','started',2);
 const days=[...new Set([observationDay(product.checkedAt),observationDay(membership.checkedAt)])].sort(),day=days.at(-1)!;
 const productArchive=await readProductHistory(products),membershipArchive=await readMembershipHistory(members);
 const digest=buildDailyDigest(day,productArchive,membershipArchive);
 const output=await writeMembershipReport(join(reports,'daily-'+day+'-'+randomUUID()+'.html'),renderDailyDigest(digest));
 const productStates=[...product.sources.flatMap(s=>[s.latest.ok,s.recent.ok]),...(product.chatgpt?[product.chatgpt.ok]:[]),...(product.models?[product.models.ok]:[])];
 const all=[...productStates,...membership.sources.map(s=>s.status==='ok')],successes=all.filter(Boolean).length;
 notify('report','completed',3);
 const inbox:LocalPublication[]=[];
 if(publishInbox)for(const d of days)inbox.push(await publishDay(root,d===day?digest:buildDailyDigest(d,productArchive,membershipArchive),now));
 return {...(publishInbox?{inbox}:{}),day,output,status:successes===0?'unavailable' as const:successes===all.length?'complete' as const:'partial' as const,successes,total:all.length,candidateCount:digest.candidates.length,candidateIds:digest.candidates.map(c=>c.id),crossDay:observationDay(product.checkedAt)!==observationDay(membership.checkedAt),truncated:digest.truncated};
}
/** Host-only publication seam. The gate must be the Kernel's real scoped
 * authorization/cancellation boundary, held through all side effects.
 * This callback type does not itself grant authority. No network collection,
 * no directory creation before the gate enters, no queue or automatic retry.
 * A refresh-only approval must not be used for this broader publication. */
export async function publishDailyObservations(options:{root:string;publishInbox:boolean;gate:<T>(commit:()=>Promise<T>)=>Promise<T>},observations:DailyObservations,now?:()=>Date){
 if(typeof options.publishInbox!=='boolean'||typeof options.gate!=='function')throw Error('explicit daily publication gate and inbox scope required');
 let entered=false;
 return options.gate(async()=>{
  if(entered)throw Error('daily publication callback already entered');
  entered=true;
  const root=await directory(resolve(options.root)),lock=await acquireTaskLock(root);
  try{return await persistDailyObservations(root,await taskDirectories(root),observations,options.publishInbox,()=>{},now);}
  finally{await rmdir(lock);}
 });
}
/** Trusted local CLI adapter; explicit one-run collection confirmation.
 * Existing progress, path, locking and result semantics remain compatible. */
export async function runDailyTask(options:{root:string;confirmed:boolean;publishInbox?:boolean;onProgress?:(event:DailyTaskProgress)=>void},deps:Collectors=collectors){
 if(options.confirmed!==true)throw Error('explicit local collection confirmation required');
 const root=await directory(resolve(options.root)),lock=await acquireTaskLock(root);
 let stage:DailyTaskStage='collect',completed=0;
 const notify:Progress=(next,state,count)=>{stage=next;completed=count;options.onProgress?.({stage,state,completed,total:3});};
 try{
  const dirs=await taskDirectories(root);
  notify('collect','started',0);
  const observations=await collectDailyObservations(deps);
  notify('collect','completed',1);
  return await persistDailyObservations(root,dirs,observations,options.publishInbox===true,notify,deps.now);
 }catch(e){notify(stage,'failed',completed);throw e;}finally{await rmdir(lock);}
}
