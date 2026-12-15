import { createHash } from 'node:crypto';
import { lstat,realpath,readFile,readdir } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { parseManifest,type PluginManifest } from '../../packages/plugin-sdk/src/index.ts';
import { planOfflineRuntime,type RuntimeApproval } from './runtime-policy.ts';
import type { CatalogWriteRecord } from './catalog-write-plan.ts';
import { drainMarkerPattern } from './managed-drain.ts';
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const managedReceiptKey=(id:string)=>{
 if(typeof id!=='string'||id.length>96||id!==id.trim()||!/^managed\.[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/.test(id))throw Error('managed plugin ID required');
 return createHash('sha256').update(id).digest('hex');
};
export type ManagedTool={schema:1;installationId:string;manifest:PluginManifest;approval:RuntimeApproval;approvalId:string;enabled:boolean;updatedAt:string;stateVersion:string};
export function admitManagedTool(manifest:unknown,approval:unknown){
 const m=parseManifest(manifest),p=planOfflineRuntime(m,approval);managedReceiptKey(m.id);
 if((p.profile==='offline-tool-v1'?m.kind!=='tool':m.kind!=='service')||m.dependencies.length)throw Error('managed profile currently supports matching offline tools/services or static parent only');
 return {manifest:m,approval:{pluginId:p.pluginId,version:p.version,image:p.image,profile:p.profile} as RuntimeApproval};
}
export function validateManagedReceipt(v:unknown):ManagedTool{
 const r=v as ManagedTool;
 if(!r||r.schema!==1||typeof r.installationId!=='string'||!uuid.test(r.installationId)||typeof r.approvalId!=='string'||!uuid.test(r.approvalId)||
 typeof r.stateVersion!=='string'||!uuid.test(r.stateVersion)||typeof r.enabled!=='boolean'||typeof r.updatedAt!=='string'||!Number.isFinite(Date.parse(r.updatedAt)))throw Error('invalid managed installation');
 const normalized=admitManagedTool(r.manifest,r.approval);
 return {...r,...normalized};
}
// Both targeted lifecycle reads and full catalog scans enforce the same receipt rules.
async function readReceipt(root:string,name:string){
 const path=join(root,name),s=await lstat(path);
 if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>65536)throw Error('unsafe managed receipt');
 const record=validateManagedReceipt(JSON.parse(await readFile(path,'utf8')));
 if(managedReceiptKey(record.manifest.id)+'.json'!==name)throw Error('managed owner mismatch');
 return record;
}
export async function requireManagedRecord(root:string,id:string){
 const name=managedReceiptKey(id)+'.json';
 try{
  const record=await readReceipt(root,name);
  if(record.manifest.id!==id)throw Error('managed owner mismatch');
  return record;
 }catch(e){if(missing(e))throw Error('managed tool not installed');throw e;}
}
export async function readManagedRecords(root:string){
   const out:ManagedTool[]=[];
   for(const name of (await readdir(root)).sort()){
    if(name==='.lock'||/^\.tmp-[a-f0-9-]{36}$/.test(name))continue;
    if(drainMarkerPattern.test(name)){
     const marker=await lstat(join(root,name));if(!marker.isDirectory()||marker.isSymbolicLink())throw Error('unsafe managed drain marker');continue;
    }
    if(!/^[a-f0-9]{64}\.json$/.test(name))throw Error('unexpected managed receipt');
    out.push(await readReceipt(root,name));
   }return out;
 }

export const managedRevision=(tool:ManagedTool)=>tool.installationId+':'+tool.stateVersion;
export function managedCatalogRecord(tool:ManagedTool):CatalogWriteRecord{
 return {manifest:tool.manifest,source:'managed',revision:managedRevision(tool),desiredEnabled:tool.enabled};
}
export function managedCatalogRecords(records:readonly ManagedTool[]):CatalogWriteRecord[]{
 return records.map(managedCatalogRecord);
}
/** Caller owns the common catalog write lock. A legacy/stale managed lock blocks
 * the preflight. Read-only list operations may cause harmless retryable contention. */
export async function readManagedCatalogPeer(location:string):Promise<CatalogWriteRecord[]>{
 const requested=resolve(location);
 let stat;try{stat=await lstat(requested);}catch(e){if(missing(e))return [];throw e;}
 if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('unsafe managed tool root');
 const root=await realpath(requested),lock=join(root,'.lock');
 const assertUnlocked=async()=>{
  try{await lstat(lock);}catch(e){if(missing(e))return;throw e;}
  throw Error('store locked; managed catalog peer active or stale');
 };
 await assertUnlocked();
 const records=await readManagedRecords(root);
 await assertUnlocked();
 return managedCatalogRecords(records);
}
