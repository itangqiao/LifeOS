import {lstat,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {FilesystemSupervisor} from './filesystem.ts';
import {withCatalogWriteLock} from './catalog-write-lock.ts';
import {readLocalInbox} from '../../plugins/ai-intelligence/src/local-inbox.ts';
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
async function privateDirectory(path:string){
 try{
  const s=await lstat(path);
  if(!s.isDirectory()||s.isSymbolicLink()||await realpath(path)!==path||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe intelligence archive');
  return true;
 }catch(e){if(missing(e))return false;throw e;}
}
export class InboxInactive extends Error{}
/** Fixed local read of the existing daily archive; no new publication authority.
 * Serialize with lifecycle changes and reuse the receipt reader's own lock. */
export async function observeIntelligenceInbox(staticRoot:string){
 return withCatalogWriteLock(staticRoot,async()=>{
  const active=(await new FilesystemSupervisor(staticRoot).status()).statuses.find(s=>s.manifest.id==='ai.intelligence');
  if(!active?.effective||active.manifest.kind!=='native')throw new InboxInactive('AI intelligence inactive');
  const root=join(await realpath(resolve(staticRoot)),'.kernel-daily'),inbox=join(root,'inbox');
  const initialized=await privateDirectory(root)&&await privateDirectory(inbox);
  const rows=initialized?await readLocalInbox(inbox):[];
  return {initialized,checkedAt:new Date().toISOString(),rows:rows.map(r=>({id:r.candidate.id,day:r.day,source:r.candidate.event.source,title:r.candidate.event.title,kind:r.candidate.event.kind,date:r.candidate.event.date,precision:r.candidate.event.precision,publishedAt:r.publishedAt}))};
 });
}
export type IntelligenceInboxView=Awaited<ReturnType<typeof observeIntelligenceInbox>>;
