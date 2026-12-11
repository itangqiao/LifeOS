import { randomUUID } from 'node:crypto';
import { mkdir,lstat,realpath,readdir,readFile,writeFile,rename,rm } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { SOURCES,type ReleaseReport,type ReadResult } from './releases.ts';
import { rememberSources,validateSourceMemory,type SourceMemory } from './source-memory.ts';
const KEYS=['codex.latest','codex.recent','gemini-cli.latest','gemini-cli.recent','chatgpt','models'] as const;
type Key=typeof KEYS[number];
type State='ok'|'error'|'not-collected';
export type ProductAttempt={schema:1;checkedAt:string;successes:SourceMemory;states:Record<Key,State>};
const MAX_RECORDS=366,MAX_BYTES=512*1024,MAX_TOTAL=64*1024*1024;
const FILE=/^attempt-[a-f0-9-]{36}\.json$/,TEMP=/^\.attempt-[a-f0-9-]{36}\.tmp$/;
const iso=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function state<T>(v:ReadResult<T>|undefined):State{return !v?'not-collected':v.ok?'ok':'error';}
export function makeProductAttempt(report:ReleaseReport):ProductAttempt{
 const successes=rememberSources(report);
 const states=Object.fromEntries(KEYS.map(k=>{
  if(k==='chatgpt')return [k,state(report.chatgpt)];
  if(k==='models')return [k,state(report.models)];
  const [id,endpoint]=k.split('.'),s=report.sources.find(r=>r.source.id===id)!;
  return [k,endpoint==='latest'?state(s.latest):state(s.recent)];
 })) as Record<Key,State>;
 return validateProductAttempt({schema:1,checkedAt:report.checkedAt,successes,states});
}
export function validateProductAttempt(raw:unknown):ProductAttempt{
 const r=raw as ProductAttempt;
 if(!r||r.schema!==1||!iso(r.checkedAt)||!r.states||Object.keys(r.states).length!==KEYS.length)throw Error('invalid product attempt');
 const successes=validateSourceMemory(r.successes);
 const states={} as Record<Key,State>;
 for(const k of KEYS){
  const s=r.states[k];
  if(!['ok','error','not-collected'].includes(s))throw Error('invalid product source state');
  const [id,endpoint]=k.split('.');
  const slot=successes.releases.find(x=>x.id===id);
  const saved=k==='chatgpt'?successes.chatgpt:k==='models'?successes.models:endpoint==='latest'?slot?.latest:slot?.recent;
  if((s==='ok')!==Boolean(saved)||saved&&(k==='models'?saved.checkedAt>r.checkedAt:saved.checkedAt!==r.checkedAt))throw Error('product attempt evidence/state mismatch');
  if(slot&&s==='not-collected')throw Error('missing required release observation');
  states[k]=s;
 }
 return {schema:1,checkedAt:r.checkedAt,successes,states};
}
function result<T>(s:State,saved:{value:T}|undefined):ReadResult<T>|undefined{
 return s==='not-collected'?undefined:s==='ok'?{ok:true,value:saved!.value}:{ok:false,error:'archived collection failure'};
}
/** Reconstruct only the current attempt, never promote fallback evidence to success. */
export function attemptReport(attempt:ProductAttempt):ReleaseReport{
 const a=validateProductAttempt(attempt),m=a.successes;
 const sources=SOURCES.map(source=>{
  const s=m.releases.find(r=>r.id===source.id)!;
  const latest=result(a.states[source.id+'.latest' as Key],s.latest)!;
  const recent=result(a.states[source.id+'.recent' as Key],s.recent)!;
  return {source,latest,recent};
 });
 const chatgpt=result(a.states.chatgpt,m.chatgpt),models=result(a.states.models,m.models);
 return {checkedAt:a.checkedAt,sources,...(chatgpt?{chatgpt}:{}),...(models?{models}:{})};
}
async function directory(location:string,create:boolean){
 const path=resolve(location);if(create)await mkdir(path,{recursive:true,mode:0o700});
 const st=await lstat(path);if(!st.isDirectory()||st.isSymbolicLink())throw Error('unsafe product history directory');
 return realpath(path);
}
async function locked<T>(root:string,fn:()=>Promise<T>){
 const lock=join(root,'.lock');
 try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('product history busy; verify owner before removing a stale lock');throw e;}
 try{return await fn();}finally{await rm(lock,{recursive:true,force:true});}
}
async function records(root:string){
 const names=(await readdir(root)).filter(n=>n!=='.lock'&&!TEMP.test(n)).sort();
 if(names.length>MAX_RECORDS||names.some(n=>!FILE.test(n)))throw Error('invalid product history inventory');
 let total=0;const attempts:ProductAttempt[]=[];
 for(const n of names){
  const p=join(root,n),st=await lstat(p);
  if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>MAX_BYTES||total+st.size>MAX_TOTAL)throw Error('unsafe or oversized product history record');
  const bytes=await readFile(p);total+=bytes.length;
  if(bytes.length>MAX_BYTES||total>MAX_TOTAL)throw Error('product history size limit');
  attempts.push(validateProductAttempt(JSON.parse(bytes.toString('utf8'))));
 }
 attempts.sort((a,b)=>a.checkedAt.localeCompare(b.checkedAt));
 if(attempts.some((a,i)=>i>0&&a.checkedAt<=attempts[i-1].checkedAt))throw Error('duplicate product observation time');
 return {attempts,total};
}
export async function readProductHistory(location:string){
 const root=await directory(location,false);return locked(root,async()=>(await records(root)).attempts);
}
export async function appendProductAttempt(location:string,report:ReleaseReport){
 const attempt=makeProductAttempt(report),root=await directory(location,true);
 return locked(root,async()=>{
  const {attempts,total}=await records(root),last=attempts.at(-1);
  if(last&&attempt.checkedAt<=last.checkedAt){
   if(attempt.checkedAt===last.checkedAt&&JSON.stringify(last)===JSON.stringify(attempt))return {attempt,created:false};
   throw Error('product attempt must follow the last observation');
  }
  const bytes=JSON.stringify(attempt)+'\n';
  if(attempts.length>=MAX_RECORDS||Buffer.byteLength(bytes)>MAX_BYTES||total+Buffer.byteLength(bytes)>MAX_TOTAL)throw Error('product history full; archive older records explicitly');
  const id=randomUUID(),temp=join(root,'.attempt-'+id+'.tmp'),target=join(root,'attempt-'+id+'.json');
  try{await writeFile(temp,bytes,{flag:'wx',mode:0o600});await rename(temp,target);}finally{await rm(temp,{force:true});}
  return {attempt,created:true};
 });
}
