import { mkdir,lstat,realpath,rmdir } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { assertNoPendingRemoval,RemovalJournalStore,CATALOG_REMOVAL_DIR } from './catalog-removal-store.ts';

export const CATALOG_WRITE_LOCK_NAME='.catalog-write.lock';

/**
 * Cooperative, fail-fast outer lock for local registry mutations.
 * Always acquire before managed/static registry locks; never reacquire inside
 * a callback. This is process-crash fail-closed, not a journal or a lease.
 * A stale directory requires explicit operator verification and recovery.
 */
async function withOuterLock<T>(staticRoot:string,fn:(root:string)=>Promise<T>):Promise<T>{
 const requested=resolve(staticRoot);
 await mkdir(requested,{recursive:true,mode:0o700});
 const stat=await lstat(requested);
 if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('unsafe catalog coordination root');
 const root=await realpath(requested),lock=join(root,CATALOG_WRITE_LOCK_NAME);
 try{await mkdir(lock,{mode:0o700});}
 catch(e){
  if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('store locked; catalog write coordination active or stale; inspect before recovery');
  throw e;
 }
 try{return await fn(root);}
 finally{
  // Cleanup failure must not overwrite an acknowledged database commit or
  // an original failure. A remaining lock continues to block normal writes.
  try{await rmdir(lock);}catch{
   try{console.warn('catalog coordination lock cleanup failed; inspect before recovery');}catch{/* diagnostic only */}
  }
 }
}

/** Ordinary lifecycle writes fail closed while any removal journal artifact
 * exists. The check is inside the same lock that journal publication uses. */
export function withCatalogWriteLock<T>(staticRoot:string,fn:()=>Promise<T>):Promise<T>{
 return withOuterLock(staticRoot,async root=>{await assertNoPendingRemoval(root);return fn();});
}
/** Internal journal-only coordinator entry. It owns the outer lock even
 * during recovery; normal registry write methods cannot be nested here.
 * No CLI or HTTP path invokes this prototype yet. */
export type RemovalScope=object;
const activeScopes=new WeakMap<RemovalScope,{root:string;store:RemovalJournalStore}>();
export function withCatalogRemovalJournal<T>(staticRoot:string,fn:(store:RemovalJournalStore,scope:RemovalScope)=>Promise<T>):Promise<T>{
 return withOuterLock(staticRoot,async root=>{
  const store=new RemovalJournalStore(join(root,CATALOG_REMOVAL_DIR)),scope={};
  activeScopes.set(scope,{root,store});
  try{return await fn(store,scope);}finally{activeScopes.delete(scope);}
 });
}
/** A scope exists only inside the actual outer-lock callback, for this root. */
export async function requireRemovalScope(staticRoot:string,scope:RemovalScope){
 const active=activeScopes.get(scope);
 if(!active||active.root!==await realpath(resolve(staticRoot)))throw Error('active removal coordination scope required');
 if(activeScopes.get(scope)!==active)throw Error('expired removal coordination scope');
 return active.store;
}
