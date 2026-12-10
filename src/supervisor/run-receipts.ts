import { mkdir,lstat,realpath,readFile,readdir,writeFile,rename,rm } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { createHash,randomUUID } from 'node:crypto';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export type CleanupEvidence={source:'execution'|'recovery';containerId:string;observedAt:string;previousState:'pending'|'uncertain'|'cleaned'};
export type ServiceRunBinding={installationId:string;stateVersion:string;manifestHash:string;imageId:string};
export type RunReceipt={schema:1;runId:string;pluginId:string;version:string;image:string;name:string;daemon:string;createdAt:string;state:'pending'|'cleaned'|'uncertain';approvalId?:string;serviceBinding?:ServiceRunBinding;resident?:true;exitCode?:number;cleanupEvidence?:CleanupEvidence};
export type RunJournal={begin:(r:Omit<RunReceipt,'schema'|'daemon'|'createdAt'|'state'>)=>Promise<void>;finish:(id:string,state:'cleaned'|'uncertain',exitCode?:number,evidence?:Omit<CleanupEvidence,'observedAt'|'previousState'>)=>Promise<void>};
function validate(v:unknown):RunReceipt{
 const r=v as RunReceipt;
 if(!r||r.schema!==1||typeof r.runId!=='string'||r.runId.length!==36||!uuid.test(r.runId)||typeof r.pluginId!=='string'||! /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/.test(r.pluginId)||r.pluginId.length>96||
 typeof r.version!=='string'||! /^\d+\.\d+\.\d+$/.test(r.version)||typeof r.image!=='string'||r.image.length>512||! /@sha256:[a-f0-9]{64}$/.test(r.image)||
 r.name!=='lifeos-offline-'+createHash('sha256').update(r.pluginId).digest('hex').slice(0,32)+'-'+r.runId.slice(0,12)||
 typeof r.daemon!=='string'||!r.daemon||r.daemon.length>256||typeof r.createdAt!=='string'||!Number.isFinite(Date.parse(r.createdAt))||
 (r.approvalId!==undefined&&(typeof r.approvalId!=='string'||r.approvalId.length!==36||!uuid.test(r.approvalId)))||
 !['pending','cleaned','uncertain'].includes(r.state)||(r.exitCode!==undefined&&(!Number.isInteger(r.exitCode)||r.exitCode<0||r.exitCode>255)))throw Error('invalid run receipt');
 const b=r.serviceBinding;
 if(b!==undefined&&(!b||typeof b!=='object'||Object.keys(b).length!==4||!r.pluginId.startsWith('managed.')||!r.approvalId||
 typeof b.installationId!=='string'||!uuid.test(b.installationId)||typeof b.stateVersion!=='string'||!uuid.test(b.stateVersion)||
 typeof b.manifestHash!=='string'||! /^[a-f0-9]{64}$/.test(b.manifestHash)||typeof b.imageId!=='string'||! /^sha256:[a-f0-9]{64}$/.test(b.imageId)))throw Error('invalid service run binding');
 if(r.resident!==undefined&&(r.resident!==true||!b))throw Error('invalid resident service receipt');
 const e=r.cleanupEvidence;
 if(e!==undefined&&(!e||r.state!=='cleaned'||!['execution','recovery'].includes(e.source)||typeof e.containerId!=='string'||! /^[a-f0-9]{64}$/.test(e.containerId)||typeof e.observedAt!=='string'||!Number.isFinite(Date.parse(e.observedAt))||!['pending','uncertain','cleaned'].includes(e.previousState)))throw Error('invalid cleanup evidence');
 return r;
}
export class RunReceipts{
 private location:string;
 constructor(root:string){this.location=resolve(root);}
 async locked<T>(fn:(root:string)=>Promise<T>){
  await mkdir(this.location,{recursive:true,mode:0o700});const s=await lstat(this.location);
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe runtime receipt root');
  const root=await realpath(this.location),lock=join(root,'.lock');
  await mkdir(lock,{mode:0o700}).catch(e=>{if(e.code==='EEXIST')throw Error('runtime receipts locked; verify no active operator before removing stale lock');throw e;});
  try{return await fn(root);}finally{await rm(lock,{recursive:true,force:true});}
 }
 /** Read-only snapshot: atomic receipt replacement allows viewing during an active run.
  * A partially written initial receipt is reported as unavailable, never fabricated.
  */
 async snapshot(){
  let s;try{s=await lstat(this.location);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {records:[],locked:false};throw e;}
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe runtime receipt root');
  const root=await realpath(this.location);
  const records=await this.list(root);
  let locked=false;try{const l=await lstat(join(root,'.lock'));if(!l.isDirectory()||l.isSymbolicLink())throw Error('unsafe receipt lock');locked=true;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
  return {records,locked};
 }
 /** Specific receipt read without taking the writer lock; used by explicit stop. */
 async readCurrent(id:string){
  const s=await lstat(this.location);
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe runtime receipt root');
  return this.read(await realpath(this.location),id);
 }
 async read(root:string,id:string){
  if(typeof id!=='string'||id.length!==36||!uuid.test(id))throw Error('invalid run ID');
  const p=join(root,id+'.json'),s=await lstat(p);
  if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>16384)throw Error('unsafe run receipt');
  const r=validate(JSON.parse(await readFile(p,'utf8')));if(r.runId!==id)throw Error('receipt identity mismatch');return r;
 }
 async list(root:string){
  const out:RunReceipt[]=[];
  for(const name of (await readdir(root)).sort()){
   if(name==='.lock'||/^\.tmp-[a-f0-9-]{36}$/.test(name))continue;
   if(!name.endsWith('.json'))throw Error('unexpected runtime receipt entry');
   out.push(await this.read(root,name.slice(0,-5)));
  }
  return out;
 }
 journal(root:string,daemon:string):RunJournal{
  return {
   begin:async record=>{
    const r=validate({...record,schema:1,daemon,createdAt:new Date().toISOString(),state:'pending'});
    const temp=join(root,'.tmp-'+randomUUID());
    // Cooperative writer lock makes the exclusive identity check and rename safe.
    const target=join(root,r.runId+'.json');
    try{await lstat(target);throw Error('duplicate run receipt');}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
    try{await writeFile(temp,JSON.stringify(r),{flag:'wx',mode:0o600});await rename(temp,target);}finally{await rm(temp,{force:true});}
   },
   finish:async(id,state,exitCode,evidence)=>{
    const old=await this.read(root,id);if(old.daemon!==daemon)throw Error('runtime daemon mismatch');
    if(old.state==='cleaned'&&state!=='cleaned')throw Error('cannot regress a cleaned receipt');
    const r=validate({...old,state,...(exitCode===undefined?{}:{exitCode}),...(evidence&&!old.cleanupEvidence?{cleanupEvidence:{...evidence,observedAt:new Date().toISOString(),previousState:old.state}}:{})});
    const temp=join(root,'.tmp-'+randomUUID());
    try{await writeFile(temp,JSON.stringify(r),{flag:'wx',mode:0o600});await rename(temp,join(root,id+'.json'));}finally{await rm(temp,{force:true});}
   }
  };
 }
}

/** An unresolved receipt from ANY installation/version of this ID blocks admission. */
export function assertNoUnresolvedRuns(records:readonly RunReceipt[],id:string){
 if(records.some(r=>r.pluginId===id&&r.state!=='cleaned'))throw Error('unresolved run receipt blocks managed lifecycle; inspect and recover first');
}
