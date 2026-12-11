import {lstat,realpath,mkdir,rmdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {FilesystemSupervisor} from './filesystem.ts';
import {withCatalogWriteLock} from './catalog-write-lock.ts';
import {readProductHistory} from '../../plugins/ai-intelligence/src/product-history.ts';
import {readMembershipHistory} from '../../plugins/ai-intelligence/src/membership-history.ts';
import {reviewDigest} from '../../plugins/ai-intelligence/src/review-ledger.ts';
import {observationDay,requireDay} from '../../plugins/ai-intelligence/src/daily-digest.ts';
import {buildIntelligenceProductView,type IntelligenceProductResponse} from '../../plugins/ai-intelligence/src/product-workspace.ts';

const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
export class HistoryDayInvalid extends Error{}
export class HistoryInactive extends Error{}
export function selectIntelligenceDay(params:URLSearchParams,now=new Date()){
 const entries=[...params.entries()],today=observationDay(now.toISOString());
 if(!entries.length)return today;
 if(entries.length!==1||entries[0][0]!=='day')throw new HistoryDayInvalid('expected one observation day');
 const day=entries[0][1];
 try{requireDay(day);if(day>today)throw Error('future day');}catch{throw new HistoryDayInvalid('invalid observation day');}
 return day;
}
async function privateDirectory(path:string){
 try{
  const s=await lstat(path);
  if(!s.isDirectory()||s.isSymbolicLink()||await realpath(path)!==path||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe intelligence archive');
  return true;
 }catch(e){if(missing(e))return false;throw e;}
}
/** Fixed local snapshot only. Reuse the catalog coordinator and the existing
 * daily-task lock in the same order as scheduled publication. GET does not
 * create archive directories, collect evidence, acknowledge or publish. */
export async function observeIntelligenceHistory(staticRoot:string,day:string,now=new Date()):Promise<IntelligenceProductResponse>{
 day=selectIntelligenceDay(new URLSearchParams({day}),now);
 return withCatalogWriteLock(staticRoot,async()=>{
  const active=(await new FilesystemSupervisor(staticRoot,undefined,undefined,500).status()).statuses.find(s=>s.manifest.id==='ai.intelligence');
  if(!active?.effective||active.manifest.kind!=='native')throw new HistoryInactive('AI intelligence inactive');
  const root=join(await realpath(resolve(staticRoot)),'.kernel-daily');
  if(!await privateDirectory(root))return {...buildIntelligenceProductView([],[],day,now),reviews:{}};
  const lock=join(root,'.daily-task.lock');
  await mkdir(lock,{mode:0o700});
  try{
   const products=join(root,'product-history'),members=join(root,'membership-history'),ledger=join(root,'review');
   const p=await privateDirectory(products)?await readProductHistory(products):[];
   const m=await privateDirectory(members)?await readMembershipHistory(members):[];
   const view=buildIntelligenceProductView(p,m,day,now);
   const rows=await privateDirectory(ledger)?await reviewDigest(ledger,view.digest):view.digest.candidates.map(candidate=>({candidate,state:'pending' as const}));
   return {...view,reviews:Object.fromEntries(rows.map(r=>[r.candidate.id,r.state]))};
  }finally{await rmdir(lock);}
 });
}
