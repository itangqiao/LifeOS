import { mkdir,lstat,realpath,readdir,readFile,writeFile,link,rm } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { observationDay,requireDay,type DailyDigest,type DigestCandidate } from './daily-digest.ts';
type Receipt={schema:1;candidate:DigestCandidate;day:string;publishedAt:string};
export type InboxReceipt=Receipt;
const ID=/^[a-f0-9]{64}$/;
const LIMIT=2000,MAX=8192;
const iso=(s:unknown):s is string=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
function validateCandidate(raw:unknown):DigestCandidate{
 const c=raw as DigestCandidate,e=c?.event;
 if(!c||typeof c.id!=='string'||!ID.test(c.id)||!iso(c.observedAt)||!e||!['ChatGPT','Codex','OpenAI 模型','会员政策'].includes(e.source)||!['new-index','changed-index'].includes(e.kind)||typeof e.title!=='string'||!e.title.trim()||e.title.length>800||!['day','timestamp','observation'].includes(e.precision))throw Error('invalid inbox candidate');
 if(e.precision==='day')requireDay(e.date);else if(!iso(e.date))throw Error('invalid inbox event date');
 return {id:c.id,observedAt:c.observedAt,event:{source:e.source,title:e.title,kind:e.kind,date:e.date,precision:e.precision}};
}
function validateReceipt(raw:unknown):Receipt{
 const r=raw as Receipt;if(!r||r.schema!==1||!iso(r.publishedAt))throw Error('invalid inbox receipt');
 const c=validateCandidate(r.candidate);
 if(requireDay(r.day)!==observationDay(c.observedAt)||r.publishedAt<c.observedAt)throw Error('invalid inbox receipt chronology');
 return {schema:1,candidate:c,day:r.day,publishedAt:r.publishedAt};
}
async function rootOf(path:string,create:boolean){
 const p=resolve(path);if(create)await mkdir(p,{recursive:true,mode:0o700});
 const s=await lstat(p);if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe inbox directory');return realpath(p);
}
async function readAll(root:string){
 const names=(await readdir(root)).filter(n=>!/^\.inbox-[a-f0-9-]{36}\.tmp$/.test(n)&&n!=='.lock');
 if(names.length>LIMIT||names.some(n=>!/^[a-f0-9]{64}\.json$/.test(n)))throw Error('invalid inbox inventory');
 const rows:Receipt[]=[];
 for(const name of names){
  const p=join(root,name),st=await lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>MAX)throw Error('unsafe inbox receipt');
  const bytes=await readFile(p);if(bytes.length>MAX)throw Error('oversized inbox receipt');
  const r=validateReceipt(JSON.parse(bytes.toString('utf8')));if(name!==r.candidate.id+'.json')throw Error('inbox receipt identity mismatch');
  rows.push(r);
 }
 return rows.sort((a,b)=>b.candidate.observedAt.localeCompare(a.candidate.observedAt)||a.candidate.id.localeCompare(b.candidate.id));
}
async function locked<T>(root:string,fn:()=>Promise<T>){
 const lock=join(root,'.lock');try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('inbox busy; verify owner before removing stale lock');throw e;}
 try{return await fn();}finally{await rm(lock,{recursive:true,force:true});}
}
export async function readLocalInbox(location:string){
 let root:string;
 try{root=await rootOf(location,false);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return [];throw e;}
 return locked(root,()=>readAll(root));
}
/** Publish selected-day candidates to a local durable inbox; no external delivery.
 * Partial writes survive failure. Explicit retry skips exact prior receipts. */
export async function publishLocalInbox(location:string,digest:DailyDigest,confirmed:boolean,now=()=>new Date()){
 if(confirmed!==true)throw Error('explicit local inbox confirmation required');
 requireDay(digest.day);
 if(!Array.isArray(digest.candidates)||digest.candidates.length>200)throw Error('invalid digest candidate inventory');
 const candidates=digest.candidates.map(validateCandidate),ids=new Set(candidates.map(c=>c.id));
 if(ids.size!==candidates.length||candidates.some(c=>observationDay(c.observedAt)!==digest.day))throw Error('invalid digest candidate identity');
 const publishedAt=now().toISOString();
 if(candidates.some(c=>c.observedAt>publishedAt))throw Error('publication predates observation');
 // Even an explicitly authorized empty publication establishes a validated empty inbox.
 const root=await rootOf(location,true);
 return locked(root,async()=>{
  const existing=new Map((await readAll(root)).map(r=>[r.candidate.id,r]));
  for(const c of candidates){
   const old=existing.get(c.id);
   if(old&&(old.day!==digest.day||JSON.stringify(old.candidate)!==JSON.stringify(c)))throw Error('inbox candidate identity conflict');
  }
  const fresh=candidates.filter(c=>!existing.has(c.id));
  if(existing.size+fresh.length>LIMIT)throw Error('inbox full; archive old receipts explicitly');
  for(const c of fresh){
   const r:Receipt={schema:1,candidate:c,day:digest.day,publishedAt},data=JSON.stringify(r)+'\n';
   if(Buffer.byteLength(data)>MAX)throw Error('inbox receipt exceeds size limit');
   const temp=join(root,'.inbox-'+randomUUID()+'.tmp');
   try{await writeFile(temp,data,{flag:'wx',mode:0o600});await link(temp,join(root,c.id+'.json'));}finally{await rm(temp,{force:true});}
  }
  return {published:fresh.length,existing:candidates.length-fresh.length};
 });
}
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function renderLocalInbox(rows:readonly Receipt[]){
 const visible=rows.slice(0,30);
 return '<section id="intelligence-inbox" aria-label="本地情报收件箱"><h2>本地情报收件箱</h2><p class="muted">已写入本地收件箱 '+rows.length+' 条 · 最近 30 条 · 独立于人工确认状态及外部通知。</p>'+
 (visible.length?'<details open><summary>查看已入箱情报</summary>'+visible.map(r=>'<article><small>'+esc(r.day)+' · '+esc(r.candidate.event.source)+'</small><p><strong>'+esc(r.candidate.event.title)+'</strong></p><small>入箱时间（UTC）：'+esc(r.publishedAt)+'</small></article>').join('')+'</details>':'<p class="muted">暂无已入箱情报。</p>')+'</section>';
}

// Public response contains display fields only, never the complete archive receipt.
export function projectInbox(initialized: boolean, rows: readonly InboxReceipt[]) {
  return {initialized,checkedAt:new Date().toISOString(),rows:rows.map(r=>({id:r.candidate.id,day:r.day,source:r.candidate.event.source,title:r.candidate.event.title,kind:r.candidate.event.kind,date:r.candidate.event.date,precision:r.candidate.event.precision,publishedAt:r.publishedAt}))};
}
export type IntelligenceInboxView = ReturnType<typeof projectInbox>;
