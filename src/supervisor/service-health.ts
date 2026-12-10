import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { realpath } from 'node:fs/promises';
export const STATIC_ORIGIN='http://127.0.0.1:3001';
export const STATIC_PORT=3001;
export const HEALTH_MARKER='lifeos-static-v1';
export type ServiceHealth={state:'ready'|'unavailable'|'mismatch';checkedAt:string};
export async function storeIdentity(path:string){
 const canonical=await realpath(resolve(path)).catch(()=>resolve(path));
 return createHash('sha256').update(canonical).digest('hex');
}
/** Fixed loopback endpoint. No caller-supplied URLs or redirects. */
export async function checkStaticHealth(expectedStore:string,fetcher:typeof fetch=fetch):Promise<ServiceHealth>{
 let state:ServiceHealth['state']='unavailable';
 try{
   const r=await fetcher(STATIC_ORIGIN+'/health',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(1500)});
   if(r.ok){
     state=r.headers.get('x-lifeos-service')===HEALTH_MARKER&&r.headers.get('x-lifeos-store')===expectedStore?'ready':'mismatch';
   }
   await r.body?.cancel();
 }catch{}
 return {state,checkedAt:new Date().toISOString()};
}
