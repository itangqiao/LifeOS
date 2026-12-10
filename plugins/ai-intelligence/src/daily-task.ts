import { mkdir,lstat,realpath,rmdir } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { collectFullIntelligence } from './full-collection.ts';
import { collectMembership } from './membership.ts';
import { appendProductAttempt,readProductHistory } from './product-history.ts';
import { appendMembershipAttempt,readMembershipHistory,writeMembershipReport } from './membership-history.ts';
import { buildDailyDigest,observationDay,renderDailyDigest } from './daily-digest.ts';
export type DailyTaskStage='collect'|'archive'|'report';
export type DailyTaskProgress={stage:DailyTaskStage;state:'started'|'completed'|'failed';completed:number;total:3};
type Collectors={products:typeof collectFullIntelligence;membership:typeof collectMembership};
const collectors:Collectors={products:collectFullIntelligence,membership:collectMembership};
async function directory(path:string){
 await mkdir(path,{recursive:true,mode:0o700});const s=await lstat(path);
 if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe daily task directory');
 return realpath(path);
}
/** Trusted local CLI adapter. The future Kernel broker must supply actual authorization;
 * a CLI confirmation is not a reusable scheduler grant. No installed plugin mutation. */
export async function runDailyTask(options:{root:string;confirmed:boolean;onProgress?:(event:DailyTaskProgress)=>void},deps:Collectors=collectors){
 if(options.confirmed!==true)throw Error('explicit local collection confirmation required');
 const root=await directory(resolve(options.root)),lock=join(root,'.daily-task.lock');
 try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('daily task busy; verify owner before removing stale lock');throw e;}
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
  const day=[observationDay(product.checkedAt),observationDay(membership.checkedAt)].sort().at(-1)!;
  const digest=buildDailyDigest(day,await readProductHistory(products),await readMembershipHistory(members));
  const output=await writeMembershipReport(join(reports,'daily-'+day+'-'+randomUUID()+'.html'),renderDailyDigest(digest));
  const productStates=[...product.sources.flatMap(s=>[s.latest.ok,s.recent.ok]),...(product.chatgpt?[product.chatgpt.ok]:[]),...(product.models?[product.models.ok]:[])];
  const all=[...productStates,...membership.sources.map(s=>s.status==='ok')],successes=all.filter(Boolean).length;
  completed++;notify('completed');
  return {day,output,status:successes===0?'unavailable' as const:successes===all.length?'complete' as const:'partial' as const,successes,total:all.length,candidateCount:digest.candidates.length,candidateIds:digest.candidates.map(c=>c.id),crossDay:observationDay(product.checkedAt)!==observationDay(membership.checkedAt),truncated:digest.truncated};
 }catch(e){notify('failed');throw e;}finally{await rmdir(lock);}
}
