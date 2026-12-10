import { createHash,randomUUID } from 'node:crypto';
import { mkdir,lstat,realpath,readFile,writeFile,rename,rm,readdir } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { parseManifest } from '../../packages/plugin-sdk/src/index.ts';
import { RunReceipts,assertNoUnresolvedRuns } from './run-receipts.ts';
import { planOfflineRuntime,type RuntimeApproval } from './runtime-policy.ts';

export type ApprovalRecord={schema:1;approvalId:string;approval:RuntimeApproval;manifestHash:string;state:'approved'|'revoked';updatedAt:string};
const validId=(id:string)=>typeof id==='string'&&id.length<=96&&id===id.trim()&&/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/.test(id);
const key=(id:string)=>{if(!validId(id))throw Error('invalid plugin ID');return createHash('sha256').update(id).digest('hex');};
const hash=(manifest:unknown)=>createHash('sha256').update(JSON.stringify(parseManifest(manifest))).digest('hex');
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
function parseRecord(raw:unknown):ApprovalRecord{
 const r=raw as ApprovalRecord,a=r?.approval;
 if(!r||r.schema!==1||typeof r.approvalId!=='string'||!/^[a-f0-9-]{36}$/.test(r.approvalId)||!a||
 !validId(a.pluginId)||typeof a.version!=='string'||!/^\d+\.\d+\.\d+$/.test(a.version)||
 (a.profile!=='offline-tool-v1'&&a.profile!=='offline-service-v1')||typeof a.image!=='string'||a.image.length>512||!/^[a-z0-9][a-z0-9._/-]+@sha256:[a-f0-9]{64}$/.test(a.image)||
 Object.keys(a).length!==4||typeof r.manifestHash!=='string'||!/^[a-f0-9]{64}$/.test(r.manifestHash)||
 !['approved','revoked'].includes(r.state)||typeof r.updatedAt!=='string'||!Number.isFinite(Date.parse(r.updatedAt)))throw Error('invalid approval record');
 return r;
}
export class RuntimeApprovals{
 private location:string;
 private runtimeRoot:string|undefined;
 constructor(root:string,runtimeRoot?:string){this.location=resolve(root);this.runtimeRoot=runtimeRoot;}
 async locked<T>(fn:(root:string)=>Promise<T>){
  await mkdir(this.location,{recursive:true,mode:0o700});const s=await lstat(this.location);
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe approval root');
  const root=await realpath(this.location),lock=join(root,'.lock');
  try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('runtime approvals locked; active experiment or stale lock requires operator verification');throw e;}
  try{return await fn(root);}finally{await rm(lock,{recursive:true,force:true});}
 }
 private async read(root:string,id:string):Promise<ApprovalRecord|null>{
  const path=join(root,key(id)+'.json');
  let s;try{s=await lstat(path);}catch(e){if(missing(e))return null;throw e;}
  if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>16384)throw Error('unsafe approval file');
  const record=parseRecord(JSON.parse(await readFile(path,'utf8')));
  if(record.approval.pluginId!==id)throw Error('approval owner mismatch');
  return record;
 }
 private async write(root:string,r:ApprovalRecord){
  const temp=join(root,'.tmp-'+randomUUID());
  try{await writeFile(temp,JSON.stringify(r),{flag:'wx',mode:0o600});await rename(temp,join(root,key(r.approval.pluginId)+'.json'));}finally{await rm(temp,{force:true});}
 }
 async approve(manifest:unknown,input:unknown){
  const p=planOfflineRuntime(manifest,input),approval:RuntimeApproval={pluginId:p.pluginId,version:p.version,image:p.image,profile:p.profile};
  return this.locked(async root=>{
   const old=await this.read(root,p.pluginId);
   if(old?.state==='approved')throw Error('existing approval must be revoked before replacement');
   const record:ApprovalRecord={schema:1,approvalId:randomUUID(),approval,manifestHash:hash(manifest),state:'approved',updatedAt:new Date().toISOString()};
   await this.write(root,record);return record;
  });
 }
 async revoke(id:string){
  return this.locked(async root=>{
   const old=await this.read(root,id);if(!old||old.state!=='approved')throw Error('active approval not found');
   if(old.approval.profile==='offline-service-v1'&&this.runtimeRoot){
    const receipts=new RunReceipts(this.runtimeRoot);
    await receipts.locked(async runtime=>assertNoUnresolvedRuns(await receipts.list(runtime),id));
   }
   const record:ApprovalRecord={...old,state:'revoked',updatedAt:new Date().toISOString()};
   await this.write(root,record);return record;
  });
 }
 private async readAll(root:string){
   const result:ApprovalRecord[]=[];
   for(const filename of (await readdir(root)).sort()){
    if(filename==='.lock'||/^\.tmp-[a-f0-9-]{36}$/.test(filename))continue;
    if(!/^[a-f0-9]{64}\.json$/.test(filename))throw Error('unexpected approval file');
    const p=join(root,filename),s=await lstat(p);
    if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>16384)throw Error('unsafe approval file');
    const r=parseRecord(JSON.parse(await readFile(p,'utf8')));
    if(key(r.approval.pluginId)+'.json'!==filename)throw Error('approval owner mismatch');
    result.push(r);
   }return result;
 }
 async list(){return this.locked(root=>this.readAll(root));}
 /** Snapshot of individually atomic records; does not acquire or create a writer lock. */
 async snapshot(){
  let s;try{s=await lstat(this.location);}catch(e){if(missing(e))return {records:[] as ApprovalRecord[],locked:false};throw e;}
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe approval root');
  const root=await realpath(this.location),records=await this.readAll(root);
  let locked=false;try{const l=await lstat(join(root,'.lock'));if(!l.isDirectory()||l.isSymbolicLink())throw Error('unsafe approval lock');locked=true;}catch(e){if(!missing(e))throw e;}
  return {records,locked};
 }
 /** Prevent a new experimental admission while removing a managed registration. */
 async withRevokedOrMissing<T>(id:string,fn:()=>Promise<T>){
  return this.locked(async root=>{
   const r=await this.read(root,id);
   if(r?.state==='approved')throw Error('revoke active approval before uninstall');
   return fn();
  });
 }
 /** Hold the approval lock for the whole admitted run; revoke is rejected while busy. */
 async withApproved<T>(manifest:unknown,input:unknown,fn:(record:ApprovalRecord)=>Promise<T>){
  const p=planOfflineRuntime(manifest,input);
  return this.locked(async root=>{
   const record=await this.read(root,p.pluginId);
   if(!record||record.state!=='approved'||record.approval.version!==p.version||record.approval.image!==p.image||record.approval.profile!==p.profile||record.manifestHash!==hash(manifest))throw Error('matching active operator approval required');
   return fn(record);
  });
 }
}
export const localApprovals=()=>new RuntimeApprovals(process.env.LIFEOS_APPROVAL_HOME??resolve('.lifeos/runtime-approvals'),process.env.LIFEOS_RUNTIME_HOME??resolve('.lifeos/runtime-runs'));
