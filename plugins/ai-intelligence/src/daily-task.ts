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
/** Trusted local CLI adapter. The future Kernel broker must supply actual authorization;
 * a CLI confirmation is not a reusable scheduler grant. No installed plugin mutation. */
export async function runDailyTask(options:{root:string;confirmed:boolean;publishInbox?:boolean;onProgress?:(event:DailyTaskProgress)=>void},deps:Collectors=collectors){
 if(options.confirmed!==true)throw Error('explicit local collection confirmation required');
 const root=await directory(resolve(options.root)),lock=await acquireTaskLock(root);
 let stage:DailyTaskStage='collect',completed=0;
 const notify=(state:DailyTaskProgress['state'])=>options.onProgress?.({stage,state,completed,total:3});
 try{
  const products=await directory(join(root,'product-history')),members=await directory(join(root,'membership-history')),reports=await directory(join(root,'reports'));
  notify('started');
  const [product,membership]=await Promise.all([deps.products(),deps.membership()]);
  completed++;notify('completed');
  stage='archive';notify('started');
  // Independent immutable archives. If the second write fails, the first is retained;
  // no cross-file transaction or claim of a completed report.
  await appendProductAttempt(products,product);
  await appendMembershipAttempt(members,membership);
  completed++;notify('completed');
  stage='report';notify('started');
  const days=[...new Set([observationDay(product.checkedAt),observationDay(membership.checkedAt)])].sort(),day=days.at(-1)!;
  const productArchive=await readProductHistory(products),membershipArchive=await readMembershipHistory(members);
  const digest=buildDailyDigest(day,productArchive,membershipArchive);
  const output=await writeMembershipReport(join(reports,'daily-'+day+'-'+randomUUID()+'.html'),renderDailyDigest(digest));
  const productStates=[...product.sources.flatMap(s=>[s.latest.ok,s.recent.ok]),...(product.chatgpt?[product.chatgpt.ok]:[]),...(product.models?[product.models.ok]:[])];
  const all=[...productStates,...membership.sources.map(s=>s.status==='ok')],successes=all.filter(Boolean).length;
  completed++;notify('completed');
  const inbox:LocalPublication[]=[];
  if(options.publishInbox===true)for(const d of days)inbox.push(await publishDay(root,d===day?digest:buildDailyDigest(d,productArchive,membershipArchive),deps.now));
  return {...(options.publishInbox===true?{inbox}:{}),day,output,status:successes===0?'unavailable' as const:successes===all.length?'complete' as const:'partial' as const,successes,total:all.length,candidateCount:digest.candidates.length,candidateIds:digest.candidates.map(c=>c.id),crossDay:observationDay(product.checkedAt)!==observationDay(membership.checkedAt),truncated:digest.truncated};
 }catch(e){notify('failed');throw e;}finally{await rmdir(lock);}
}
