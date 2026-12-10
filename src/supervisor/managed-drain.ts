import { createHash } from 'node:crypto';
import { lstat,mkdir,rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { ManagedTool } from './managed-registry.ts';

export const drainMarkerPattern=/^\.drain-[a-f0-9]{64}$/;
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
function path(root:string,r:ManagedTool){
 // Bind a request to this precise installation and desired-state revision.
 return join(root,'.drain-'+createHash('sha256').update(JSON.stringify([r.manifest.id,r.installationId,r.stateVersion])).digest('hex'));
}
export async function hasDrainRequest(root:string,r:ManagedTool){
 let s;try{s=await lstat(path(root,r));}catch(e){if(missing(e))return false;throw e;}
 if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe managed drain marker');
 return true;
}
/** Atomic, idempotent barrier independent of the active run's writer lock.
 * An admitted in-flight run may finish; finalization must take the normal lock.
 */
export async function requestDrainMarker(root:string,r:ManagedTool){
 try{await mkdir(path(root,r),{mode:0o700});}
 catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
 if(!await hasDrainRequest(root,r))throw Error('managed drain request changed; refresh state');
}
export async function clearDrainMarker(root:string,r:ManagedTool){
 if(await hasDrainRequest(root,r)){
  try{await rmdir(path(root,r));}catch(e){if(!missing(e))throw e;}
 }
}
export async function assertNoDrainRequest(root:string,r:ManagedTool){
 if(await hasDrainRequest(root,r))throw Error('managed drain requested; new execution blocked');
}
