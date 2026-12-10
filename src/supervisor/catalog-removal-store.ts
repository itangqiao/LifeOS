import { lstat,mkdir,readFile,readdir,realpath,rename,rm,rmdir,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { validateRemovalJournal,type RemovalJournal } from './catalog-removal-journal.ts';

const missing=(e:unknown)=>(e as NodeJS.ErrnoException).code==='ENOENT';
/** Prototype durable checkpoint store. Separate lock serializes updates;
 * caller must additionally own the lifecycle coordination lock. No registry
 * path is accepted from journal content. No automatic stale-lock recovery. */
export class RemovalJournalStore{
 private location:string;
 constructor(root:string){this.location=resolve(root);}
 private async locked<T>(fn:(root:string)=>Promise<T>){
  await mkdir(this.location,{recursive:true,mode:0o700});
  const s=await lstat(this.location);
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe removal journal root');
  const root=await realpath(this.location),lock=join(root,'.lock');
  try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('removal journal locked; inspect before recovery');throw e;}
  try{
   if((await readdir(root)).some(name=>name!=='.lock'&&name!=='removal.json'))throw Error('unexpected removal journal artifact; inspect before recovery');
   return await fn(root);
  }finally{await rmdir(lock);}
 }
 private async read(root:string){
  const file=join(root,'removal.json');
  let s;try{s=await lstat(file);}catch(e){if(missing(e))return null;throw e;}
  if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>256*1024)throw Error('unsafe removal journal');
  return validateRemovalJournal(JSON.parse(await readFile(file,'utf8')));
 }
 private async write(root:string,j:RemovalJournal){
  const tmp=join(root,'.tmp-'+randomUUID());
  try{await writeFile(tmp,JSON.stringify(j),{flag:'wx',mode:0o600});await rename(tmp,join(root,'removal.json'));}
  finally{await rm(tmp,{force:true});}
 }
 async current(){return this.locked(root=>this.read(root));}
 async begin(journal:RemovalJournal){
  const j=validateRemovalJournal(journal);
  if(j.completed!==0)throw Error('new removal journal must start at zero');
  return this.locked(async root=>{if(await this.read(root))throw Error('existing removal journal requires recovery');await this.write(root,j);return j;});
 }
 async checkpoint(next:RemovalJournal,expectedCompleted:number){
  const j=validateRemovalJournal(next);
  return this.locked(async root=>{
   const old=await this.read(root);
   if(!old||old.planHash!==j.planHash||old.completed!==expectedCompleted||j.completed!==old.completed+1)throw Error('stale removal checkpoint');
   await this.write(root,j);return j;
  });
 }
 /** A completed checkpoint may be explicitly cleared by the future coordinator.
  * Keep audit history outside this prototype. */
 async clearCompleted(planHash:string){
  return this.locked(async root=>{
   const j=await this.read(root);
   if(!j||j.planHash!==planHash||j.completed!==j.steps.length)throw Error('incomplete removal journal');
   await rm(join(root,'removal.json'));
  });
 }
}

export const CATALOG_REMOVAL_DIR='.catalog-removal';
/** Called with the common outer lock held. Never create or repair artifacts
 * here. Any unexpected item (including a stale temporary file or lock)
 * requires explicit inspection. Even completed journals block until cleared. */
export async function assertNoPendingRemoval(staticRoot:string){
 const root=join(staticRoot,CATALOG_REMOVAL_DIR);
 let s;try{s=await lstat(root);}catch(e){if(missing(e))return;throw e;}
 if(!s.isDirectory()||s.isSymbolicLink()||await realpath(root)!==root)throw Error('store locked; unsafe removal journal directory; inspect before recovery');
 if((await readdir(root)).length)throw Error('store locked; catalog removal journal requires recovery');
}

/** Advisory status can be read while a live or stale writer owns the lock.
 * It never repairs or deletes artifacts. Report checkpoint count, not actual
 * deletion count: a registry step may have committed before its checkpoint. */
export async function observeRemovalJournal(staticRoot:string,outerLockName:string){
 const requested=resolve(staticRoot);
 const inspectDir=async(p:string)=>{
  let s;try{s=await lstat(p);}catch(e){if(missing(e))return false;throw e;}
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe removal status directory');
  return true;
 };
 if(!await inspectDir(requested))return {state:'idle' as const,outerLocked:false,journalLocked:false,advisory:true as const};
 const root=await realpath(requested),base=join(root,CATALOG_REMOVAL_DIR);
 const outerLocked=await inspectDir(join(root,outerLockName));
 if(!await inspectDir(base))return {state:outerLocked?'busy' as const:'idle' as const,outerLocked,journalLocked:false,advisory:true as const};
 const names=await readdir(base),journalLocked=await inspectDir(join(base,'.lock'));
 const unexpectedArtifacts=names.some(n=>n!=='.lock'&&n!=='removal.json');
 if(unexpectedArtifacts)return {state:'inspection-required' as const,outerLocked,journalLocked,advisory:true as const};
 const path=join(base,'removal.json');
 let stat;try{stat=await lstat(path);}catch(e){
  if(missing(e))return {state:outerLocked||journalLocked?'busy' as const:'idle' as const,outerLocked,journalLocked,advisory:true as const};
  throw e;
 }
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>256*1024)throw Error('unsafe removal journal');
 // Atomic replacement means this read can observe the previous or next
 // checkpoint. If a concurrent completion removes it, ask for fresh status.
 const j=validateRemovalJournal(JSON.parse(await readFile(path,'utf8')));
 return {state:'pending' as const,outerLocked,journalLocked,advisory:true as const,
  operationId:j.operationId,target:j.target,planHash:j.planHash,checkpointed:j.completed,total:j.steps.length,
  steps:j.steps.map((s,i)=>({id:s.id,source:s.source,checkpointed:i<j.completed})),
  data:j.data};
}
