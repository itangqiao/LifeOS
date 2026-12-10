import { mkdir,lstat,realpath,rmdir } from 'node:fs/promises';
import { join,resolve } from 'node:path';

export const CATALOG_WRITE_LOCK_NAME='.catalog-write.lock';

/**
 * Cooperative, fail-fast outer lock for local registry mutations.
 * Always acquire before managed/static registry locks; never reacquire inside
 * a callback. This is process-crash fail-closed, not a journal or a lease.
 * A stale directory requires explicit operator verification and recovery.
 */
export async function withCatalogWriteLock<T>(staticRoot:string,fn:()=>Promise<T>):Promise<T>{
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
 try{return await fn();}
 finally{await rmdir(lock);}
}
